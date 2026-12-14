"""One-time modelling pass on the preserved Ozerki district. Distances are in metres."""
import sys
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from math import sin, cos, pi, tau, atan2, hypot, sqrt, exp
from random import Random
import bpy
import bmesh
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).parent))
from district import ASSETS, collection, link, finish
from kit import Parts, paint

inputs, output = [Path(arg).resolve() for arg in sys.argv[-2:]]
if output.exists() or 'Есенина • июль' in bpy.data.collections:
    raise ValueError('Use a new filename and the original district scene')
sc=bpy.context.scene
rng=Random(17072007)
court=collection('Есенина • июль',bpy.data.collections['Street'])
housing=collection('01 • Дома и подъезды',court)
fleet=collection('02 • Парковка',court)
garden=collection('03 • Озеленение',court)
park=bpy.data.collections['01  Есенина']
archive=collection('92  Есенина • до реконструкции')
archive.hide_render=archive.hide_viewport=True

def retire(obj):
    for group in list(obj.users_collection):
        group.objects.unlink(obj)
    archive.objects.link(obj)
for obj in list(bpy.data.collections['31  Машины, остановки, переходы'].objects):
    if obj.name.startswith('ВАЗ-') and 547<obj.location.x<588:
        retire(obj)
for obj in list(bpy.data.collections['Лоджии • Есенина'].objects):
    retire(obj)

def rgb(color):
    return [(int(color[i:i+2],16)/255)**2.2 for i in (0,2,4)]

def relief(mat,asset,strength,layer=None):
    nodes=mat.node_tree.nodes
    wire=mat.node_tree.links.new
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(inputs/(asset+'_nor_gl_1k.jpg')),check_existing=True)
    tex.image.colorspace_settings.name='Non-Color'
    tex.location=(-870,-350)
    bump=nodes.new('ShaderNodeNormalMap')
    bump.inputs['Strength'].default_value=strength
    bump.location=(-465,-320)
    if layer:
        uv=nodes.new('ShaderNodeUVMap')
        uv.uv_map=bump.uv_map=layer
        uv.location=(-1170,-370)
        wire(uv.outputs[0],tex.inputs[0])
    wire(tex.outputs[0],bump.inputs['Color'])
    wire(bump.outputs[0],nodes['Principled BSDF'].inputs['Normal'])
    return mat

def mineral(name,asset,tint,amount=.42,rough=.84):
    m=finish(name,rgb(tint),rough,0,inputs/(asset+'_diff_1k.jpg'))
    if amount:
        relief(m,asset,amount)
    return m

def numbered(p,label,center,size,m):
    # Local XY horizontal, text facing -Y. Keep the signs editable as mesh.
    curve=bpy.data.curves.new('Sign','FONT')
    curve.body=label
    curve.size=size
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.resolution_u=3
    obj=link('Type',curve,housing)
    mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mesh.calc_loop_triangles()
    x,y,z=center
    for tri in mesh.loop_triangles:
        p.face(m,[(x+mesh.vertices[i].co.x,y,z+mesh.vertices[i].co.y) for i in tri.vertices])
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(curve)
    bpy.data.meshes.remove(mesh)

def weld(obj,angle=.78):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.00008)
    for f in bm.faces:
        f.smooth=True
    for edge in bm.edges:
        edge.smooth=edge.is_manifold and edge.calc_face_angle(0)<angle
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

black=paint('EPDM • уплотнитель','171a1c',.81)
iron=paint('Тёмная сталь','3d4546',.48,.46)
zinc=paint('Оцинковка','b1b8b8',.36,.62)
nickel=paint('Никель','dde2df',.2,.8)
milk=paint('Старая эмаль','d8d5c6',.46,.06)
rust=paint('Сурик','884c35',.74,.22)
gas=paint('Охра • газ','ba893b',.53,.2)
asphalt=mineral('Двор • асфальт','asphalt_02','bebabe',.45)
cement=mineral('Торец • бетон','concrete_wall_004','b7b1a6')
buff=mineral('Панель • песок','concrete_wall_004','fff2d6')
pink=mineral('Панель • кирпич','concrete_wall_004','d39581')
chalk=mineral('Панель • известь','concrete_wall_004','ffffff')
pebble=mineral('Панель • цоколь','concrete_wall_004','77777a')
stone=mineral('Ступени • отсев','concrete_wall_004','a6a8a6')
moss=paint('Дверь • хвоя','28514f',.42,.25)
blue=paint('Домовой знак','16416e',.38,.22)
glass=[paint('Окно • '+key,key,.118,.72) for key in ['526875','41494a','647781','344047','8b918e','656563']]
glow=paint('Свет под козырьком','ffda97')
bsdf=glow.node_tree.nodes['Principled BSDF']
bsdf.inputs['Emission Color'].default_value=(1,.67,.23,1)
bsdf.inputs['Emission Strength'].default_value=2.1
buildings={b['id']:b for b in json.loads((ASSETS.parent/'osm.json').read_text())['buildings']}

def entry(parent,origin,yaw,no,label,door):
    p=Parts()
    # Pivot at the centre of the landing for the exported collision.
    p.box(stone,0,0,.142,3.02,1.66,.28)
    p.box(stone,0,-.98,.074,3.04,.34,.15)
    p.box(iron,0,.63,1.39,1.65,.17,2.25)
    for x,w in [(-.54,.46),(.25,1.05)]:
        p.box(door,x,.523,1.385,w,.076,2.129)
        for z,h in [(1.07,1.31),(2.05,.47)]:
            p.box(iron,x,.475,z,w-.093,.024,h)
            p.box(door,x,.459,z,w-.141,.02,h-.052)
        p.box(zinc,x,.472,.395,w-.045,.016,.115)
    p.box(black,-.51,.432,1.45,.156,.06,.323)
    p.box(zinc,-.51,.398,1.545,.115,.01,.063)
    for u in range(3):
        for v in range(4):
            p.box(zinc,-.55+u*.039,.394,1.47-v*.036,.023,.014,.017)
    for level in (1.11,1.38):
        p.tube(nickel,(-.135,.48,level),(-.135,.36,level),.018)
    p.tube(nickel,(-.135,.36,1.11),(-.135,.36,1.38),.019)
    p.box(cement,0,.12,2.678,3.46,2.11,.184)
    p.box(iron,0,.12,2.797,3.54,2.17,.064)
    p.box(zinc,0,-.96,2.74,3.58,.037,.13)
    for s in (-1,1):
        p.box(pebble,s*.888,.49,1.42,.18,.7,2.31)
        p.tube(iron,(s*1.29,.87,2.04),(s*1.29,-.77,2.6),.036)
        for y in (.16,-.81):
            p.tube(iron,(s*1.37,y,.14),(s*1.37,y,1.18),.031)
        p.tube(iron,(s*1.37,.19,1.19),(s*1.37,-.81,1.19),.038)
        p.tube(iron,(s*1.37,-.81,1.19),(s*1.37,-1.23,.92),.038)
    p.box(iron,0,-.14,2.56,.52,.21,.076)
    p.box(glow,0,-.14,2.509,.44,.17,.055)
    p.box(blue,1.44,.634,2.11,.69,.1,.433)
    numbered(p,label,(1.44,.574,2.105),.403,milk)
    p.box(blue,0,.47,2.402,.38,.04,.176)
    numbered(p,str(no),(0,.44,2.403),.18,milk)
    p.box(iron,-1.41,.664,1.66,.79,.063,.87)
    for k in range(11):
        u=-1.41+rng.uniform(-.255,.255)
        z=rng.uniform(1.43,1.91)
        y=.625-.004*k
        p.box(rng.choice([milk,milk,gas,cement]),u,y,z,.166,.003,.258)
        for j in range(3):
            p.box(iron,u,y-.002,z+.067-.034*j,.115,.002,.013 if j==0 else .006)
    pos=origin+Vector((sin(yaw)*.97,-cos(yaw)*.97,0))
    obj=p.make('Парадная '+label+' • '+str(no),parent,pos,[3.02,2.08,2.74])
    obj.rotation_euler.z=yaw

# Hand-placed marks for the detailed walls, where the normal ground-floor
# decals are covered by the new stonework. Keep the grilles and doors clear.
wordmarks=bpy.data.materials['Rave flyer wordmarks']
spray_runs={
    ('way/23375691',12):[(2,6,1.22,1.26,.91),(6.5,15,.53,2.25,.33),
                          (8,9,1.01,1.20,.78),(13,16,1.56,1.22,.84),(18.5,1,.50,2.13,.37)],
    ('way/105584194',22):[(2,7,1.03,1.00,.73)],
    ('way/23375681',16):[(1.5,18,.50,2.32,.37),(7.5,10,.51,1.73,.35)],
    ('relation/5464969',5):[(5.5,20,.50,2.25,.37)],
}

def elevation(key,start,end,bays,entries,balconies,style=0):
    data=buildings[key]
    ring=data['rings'][0]
    a,b=ring[start],ring[end]
    first=Vector((a[0],-a[1],0))
    axis=Vector((b[0]-a[0],a[1]-b[1],0))
    yaw=atan2(axis.y,axis.x)
    pitch=axis.length/bays
    levels=int(data['levels'])
    h=(data.get('height',levels*2.98+.72)-.04)/levels
    label={0:'12',1:'12B',2:'10B',3:'10A'}[style]
    wall=Parts()
    p=wall
    width=pitch*bays
    p.box(pebble,width/2,-.068,levels*h/2,width,.136,levels*h)
    p.box(iron,width/2,-.12,levels*h+.09,width+.2,.44,.18)
    p.box(zinc,width/2,-.335,levels*h+.12,width+.22,.043,.075)
    for j in range(bays):
        x=pitch*(j+.5)
        isbal=j in balconies
        stairs=j in entries
        if stairs:
            entry(housing,first+axis.normalized()*x,yaw,entries[j],label,moss if style in (0,2) else rust)
        for i in range(levels):
            z=i*h+.04
            skin=pink if i<min(3,levels-1) and not isbal else buff
            if style==1:
                skin=chalk if isbal else pink if j%5 in (0,1) else buff
            if style>=2:
                skin=chalk if i else cement
            if stairs:
                skin=cement if i else pebble
            def slab(l,r,b,t):
                if r-l<.001 or t-b<.001: return
                p.face(skin,[(l,-.22,b),(r,-.22,b),(r,-.22,t),(l,-.22,t)],
                       [(u/3.51,v/3.21) for u,v in [(l,b),(r,b),(r,t),(l,t)]])
            left=x-pitch*.5+.013
            right=x+pitch*.5-.013
            if stairs and not i:
                slab(left,right,z,z+h-.02)
                continue
            half=min(pitch*.42,1.28 if isbal or style>=2 else .65 if stairs else .86)
            low=z+(.64 if stairs else .89)
            high=z+h-.51
            l,r=x-half,x+half
            slab(left,l,z,z+h-.024)
            slab(r,right,z,z+h-.024)
            slab(l,r,z,low)
            slab(l,r,high,z+h-.024)
            frame=milk if rng.random()>.19 else iron
            win=glass[rng.choice([0,1,1,2,3,4,5])]
            for xx in (l,r):
                p.face(cement,[(xx,-.22,low),(xx,-.14,low),(xx,-.14,high),(xx,-.22,high)])
            p.face(pebble,[(l,-.22,high),(r,-.22,high),(r,-.14,high),(l,-.14,high)])
            p.face(win,[(l,-.149,low),(r,-.149,low),(r,-.149,high),(l,-.149,high)])
            for q in (low,high):
                p.box(frame,x,-.163,q,2*half,.045,.065)
            p.box(zinc,x,-.216,low-.035,2*half+.14,.213,.045)
            for u in (l,x-.204,r):
                p.box(frame,u,-.163,(low+high)*.5,.06,.046,high-low)
            if rng.random()<.54:
                p.box(frame,x,-.168,high-.37,half*2,.048,.045)
            if rng.random()<.41:
                # Folds of half-drawn net curtains, between the glass and outer casement.
                pleat=rng.choice((cement,stone,buff))
                for k in range(7):
                    u=l+.038+k*.048
                    p.face(pleat,[(u,-.157,low+.09),(u+.048,-.152,low+.09),
                           (u+.061,-.152,high-.022),(u,-.157,high-.022)])
            if (j*17+i*97)%11==1 and not isbal:
                p.box(iron,x+.4,-.17,high-.25,.56,.035,.43)
                for k in range(6):
                    p.box(stone,x+.4,-.205,high-.10-k*.06,.538,.025,.023)
            if i==0:
                p.box(pebble,x,-.217,.26,pitch-.016,.077,.45)
                p.box(iron,x,-.26,.3,.62,.042,.256)
                for k in range(6):
                    p.box(zinc,x+(k-2.5)*.084,-.285,.3,.014,.017,.24)
            if isbal and i>0:
                half=pitch*.5-.084
                p.box(cement,x,-.72,z,pitch-.04,1.32,.154)
                p.box(rng.choice([chalk,chalk,buff,cement]),x,-1.309,z+.56,half*2,.088,1.01)
                p.box(milk,x,-1.315,z+1.068,half*2+.06,.117,.077)
                for side in (-1,1):
                    p.box(chalk,x+side*half,-.755,z+.54,.078,1.16,1.09)
                    p.box(frame,x+side*half,-1.311,z+1.55,.064,.073,h-.061)
                if rng.random()<.78:
                    p.box(win,x,-1.283,z+(h+1.02)/2,half*2,.03,h-1.10)
                    for side in (-1,1):
                        p.box(win,x+side*half,-.75,z+(h+1.02)/2,.035,1.12,h-1.1)
                    for k in (-1,0,1):
                        p.box(frame,x+half*k/2,-1.32,z+(h+1)/2,.044,.055,h-1)
                    p.box(frame,x,-1.32,z+h-.46,half*2,.056,.046)
                else:
                    for k in range(10):
                        p.box(iron,x+(k-4.5)*(2*half/10),-1.376,z+.56,.024,.021,1.)
                    p.box(iron,x,-1.376,z+1.,half*2,.037,.05)
                if i==levels-1:
                    p.box(iron,x,-.72,z+h,pitch,1.38,.12)
            elif not stairs and i and rng.random()<.091:
                p.box(milk,x+.52,-.432,z+.473,.77,.39,.45)
                p.tube(iron,(x+.65,-.63,z+.48),(x+.65,-.666,z+.48),.19,16)
                for n in range(5):
                    p.box(zinc,x+.65,-.67,z+.48+(n-2)*.059,.279,.021,.014)
        if stairs or j==0:
            u=x-pitch*.45
            p.tube(zinc,(u,-.322,.37),(u,-.322,h*levels+.1),.084,10)
            p.tube(zinc,(u,-.322,.37),(u,-.63,.19),.084,10)
            for k in range(levels):
                p.box(iron,u,-.317,k*h+.77,.17,.176,.052)
        if stairs:
            sign=1 if j<3 else -1
            p.tube(gas,(x+pitch*.47*sign,-.31,.24),(x+pitch*.47*sign,-.31,2.96),.04)
    p.tube(gas,(0,-.386,2.97),(width,-.386,2.97),.042)
    for column,cell,bottom,w,high in spray_runs.get((key,start),[]):
        x=column*pitch
        if column%1==0:
            # Centre on the actual pier. Loggias have wider windows.
            def half_opening(j):
                return min(pitch*.42,1.28 if j in balconies or style>=2 else .86)
            left=x-pitch/2+half_opening(column-1)+.10
            right=x+pitch/2-half_opening(column)-.10
            assert right>left and column not in entries and column-1 not in entries
            x=(left+right)/2
            w=min(w,right-left)
            high=min(high,w*.79)
        u,v=(cell%6+.008)/6,(3-cell//6+.008)/4
        p.face(wordmarks,[(x+dx*w,-.227,bottom+dz*high) for dx,dz in [(-.5,0),(.5,0),(.5,1),(-.5,1)]],
               [(u+du*.984/6,v+dv*.984/4) for du,dv in [(0,0),(1,0),(1,1),(0,1)]])
    obj=p.make('Фасад '+label+' • '+str(start),housing,first)
    obj.rotation_euler.z=yaw
    obj['frontage']=key

# Surveyed outward-facing runs. The road opening at 12B stays clear.
elevation('way/23375691',12,11,20,{3:1,10:2,16:3},[1,2,5,6,8,12,13,17,18])
elevation('way/105584194',22,24,5,{3:4},[1],1)
elevation('way/105584194',27,28,3,{1:5},[2],1)
elevation('way/105584194',28,29,2,{},[],1)
elevation('way/105584194',30,31,2,{},[0],1)
elevation('way/105584194',32,33,2,{},[],1)
elevation('way/23375681',16,13,9,{4:1},[],2)
elevation('relation/5464969',5,4,8,{3:1},[],3)

# Body panels run along X, with a circular cut-out around each wheel.
tread=paint('Шина • резина','222327',.84)
satin=paint('Штамповка','a9a69d',.38,.54)
tinted=paint('Триплекс • дымка','445560',.083,.83)
stop=paint('Рассеиватель • рубин','ad1916',.22,.21)
amber=paint('Поворотник','e27618',.23,.14)
lamp=paint('Оптика','d9e3da',.21,.32)

def wheel(p,x,y,z,sign):
    def lathe(m,profile,n=24):
        def at(r,d,i):
            a=tau*i/n
            return (x+cos(a)*r,y+sign*d,z+sin(a)*r)
        for (r,d),(t,h) in zip(profile,profile[1:]):
            for i in range(n):
                poly=[at(r,d,i),at(t,h,i),at(t,h,i+1),at(r,d,i+1)]
                p.face(m,poly if sign<0 else poly[::-1])
    lathe(tread,[(.17,.085),(.205,.092),(.249,.09),(.278,.08),(z,.055),(z,-.055),(.27,-.083),(.15,-.083)])
    lathe(satin,[(.023,.102),(.09,.096),(.124,.07),(.15,.077),(.166,.098),(.176,.095),(.18,.079)])
    def stud(m,dx,dz,r,a,b,n=8):
        p.tube(m,(x+dx,y+sign*a,z+dz),(x+dx,y+sign*b,z+dz),r,n)
    for i in range(10):
        a=tau*i/10
        stud(black,cos(a)*.12,sin(a)*.12,.021,.078,.082,6)
    stud(iron,0,0,.048,.095,.117,12)
    for i in range(4):
        stud(nickel,.061*cos(i*pi*.5),.061*sin(i*pi*.5),.012,.094,.108,6)

def motor(index,color,hatch):
    mat=paint('Автоэмаль • '+color,color,.185,.47)
    p=Parts()
    w=.825 if hatch else .81
    rear,front=(-2.01,2.01) if hatch else (-2.07,2.07)
    axles=(-1.25,1.21) if hatch else (-1.22,1.20)
    tire=.288 if hatch else .291
    roof1,roof2,roof=(-1.40,.46,1.4) if hatch else (-.58,.59,1.435)
    deck,bonnet=(-1.84,1.02) if hatch else (-1.03,1.05)
    belt=.865 if hatch else .902
    def high(x):
        if x>bonnet:
            return belt-(.125 if hatch else .091)*((x-bonnet)/(front-bonnet))**1.6
        if x<deck:
            return belt-.078*((deck-x)/(deck-rear))**1.5
        return belt
    def wide(x):
        return w-.057*max(0,abs(x)-1.77)**2*10
    p.box(black,0,0,.264,3.8,1.305,.198)
    stations=[(rear,.304),(rear+.15,.211)]
    for x in axles:
        for i in range(15):
            a=pi*(1-i/14)
            stations.append((x+.355*cos(a),.25+.39*sin(a)))
    stations.extend([(front-.155,.23),(front,.28)])
    for s in (-1,1):
        for x in axles:
            wheel(p,x,s*(w-.094),tire+.052,s)
        def contour(x,a):
            d=wide(x)
            h=high(x)
            return [(x,s*(d+t),z) for t,z in [(-.042,a),(-.012,a+.048),(.002,.696),(-.012,h-.037),(-.048,h)]]
        for (x,a),(u,b) in zip(stations,stations[1:]):
            points=list(zip(contour(x,a),contour(u,b)))
            for (A,B),(C,D) in zip(points,points[1:]):
                p.face(mat,[A,B,D,C] if s<0 else [B,A,C,D])
            p.face(iron,[(x,s*(wide(x)-.042),a),(u,s*(wide(u)-.042),b),(u,s*.61,b),(x,s*.61,a)])
            if abs(u-x)<.13:
                p.tube(mat,(x,s*(wide(x)-.018),a+.036),(u,s*(wide(u)-.018),b+.036),.014,5)
        p.box(black,0,s*w,.539,1.776,.042,.062)
        p.box(black,0,s*(w-.018),.248,1.76,.054,.072)
        p.box(zinc,0,s*(w+.022),.553,1.75,.008,.01)
        for x in (-.88,.028,.91):
            p.box(iron,x,s*(w-.002),.512,.013,.017,.511)
            p.box(iron,x,s*(w-.023),.808,.013,.018,.144)
        for x in (-.73,.19):
            p.box(black,x,s*(w+.002),.735,.204,.039,.049)
            p.box(nickel,x,s*(w+.026),.747,.16,.026,.026)
        p.box(amber,1.46,s*w,.691,.104,.037,.053)
        def side(x,h):
            return (x,s*(w-.041-.134*(h-belt)/(roof-belt)),h)
        A,B,C,D=side(deck,belt),side(bonnet,belt),side(roof2,roof-.028),side(roof1,roof-.028)
        p.face(tinted,[A,B,C,D] if s<0 else [D,C,B,A])
        for a,b,r,m in [(A,B,.026,black),(B,C,.043,mat),(C,D,.028,mat),(D,A,.075,mat),
                        (side(.03,belt),side(.03,roof-.031),.041,black)]:
            p.tube(m,a,b,r,7)
        if hatch:
            p.tube(black,side(-.83,belt),side(-.83,roof-.03),.029,6)
        p.tube(black,(.81,s*(w-.069),belt+.08),(.81,s*(w+.093),belt+.123),.028,7)
        p.tube(black,(deck,s*(w-.042),belt+.018),(bonnet,s*(w-.042),belt+.018),.02,6)
        p.box(black,.805,s*(w+.129),belt+.145,.113,.195,.118)
        p.box(mat,.869,s*(w+.129),belt+.149,.025,.176,.092)
        p.box(nickel,.742,s*(w+.129),belt+.145,.015,.166,.094)
    # Rolled roof edges and gently convex windshield.
    def bridge(m,rows):
        def pt(row,u):
            x,w,z=row
            curve=.036*(1-u*u) if m==tinted else 0
            return (x+curve*(1 if x>0 else -1),w*u,z-.031*u**6)
        for a,b in zip(rows,rows[1:]):
            for i in range(8):
                t=i/4-1
                p.face(m,[pt(a,t),pt(b,t),pt(b,t+.25),pt(a,t+.25)])
    dw=w-.041
    rw=dw-.134
    ca=(deck,dw,belt+.012)
    cb=(roof1,rw,roof)
    cc=(roof2,rw,roof)
    cd=(bonnet,dw,belt+.012)
    bridge(mat,[(rear,wide(rear)-.049,high(rear)+.029),ca])
    bridge(tinted,[ca,cb])
    bridge(mat,[cb,(roof1+.14,rw-.012,roof+.017),(roof2-.12,rw-.012,roof+.017),cc])
    bridge(tinted,[cc,cd])
    bridge(mat,[cd,(front-.18,w-.064,high(front-.18)+.027),(front,wide(front)-.048,high(front)+.023)])
    for k in range(8):
        t=.11+k*.103
        x=deck+(roof1-deck)*t
        z=belt+.012+(roof-belt-.012)*t
        p.tube(iron,(x-.026,-.588,z-.015),(x-.051,0,z),.003,4)
        p.tube(iron,(x-.051,0,z),(x-.026,.588,z-.015),.003,4)
    for u in (-.46,.21):
        p.tube(black,(bonnet-.01,u-.09,belt+.035),(bonnet-.123,u+.061,belt+.153),.013,5)
        p.tube(black,(bonnet-.118,u-.112,belt+.151),(bonnet-.162,u+.36,belt+.187),.016,6)
    for s in (-1,1):
        x=front if s==1 else rear
        p.box(mat,x-s*.043,0,.551,.096,w*1.83,.522)
        # Wraparound impact strip and radiused rubber ends.
        for side in (-1,1):
            shape=[(0,.122),(w-.116,.122),(w-.064,.11),(w-.024,.08),(w,.023),(w,-.27)]
            for (u,a),(v,b) in zip(shape,shape[1:]):
                for (z,d),(q,t) in zip([(.272,-.034),(.286,-.006),(.309,0),(.399,0),(.423,-.01)],
                                       [(.286,-.006),(.309,0),(.399,0),(.423,-.01),(.444,-.049)]):
                    p.face(black,[(x+s*(a+d),side*u,z),(x+s*(b+d),side*v,z),
                                  (x+s*(b+t),side*v,q),(x+s*(a+t),side*u,q)])
        p.box(black,x-.025*s,0,.359,.166,2*w-.071,.107)
        if not hatch:
            p.box(nickel,x+s*.119,0,.373,.027,2*w-.195,.048)
        for u in (-1,1):
            p.box(black,x+s*.018,u*.54,.648,.051,.451,.202)
            p.box(lamp if s==1 else stop,x+s*.048,u*.502,.648,.021,.319,.161)
            p.box(amber,x+s*.05,u*.701,.657,.023,.077,.148)
            for k in range(5):
                p.box(zinc if s==1 else rust,x+s*.061,u*(.363+.065*k),.65,.006,.007,.132)
        if s==1:
            p.box(black,x+s*.019,0,.649,.05,.611,.247)
            for k in range(6):
                p.box(iron if hatch else zinc,x+.05,0,.548+.037*k,.012,.599,.01)
            p.box(nickel,x+.07,0,.656,.027,.063,.072)
        else:
            p.tube(iron,(x+.245,.435,.242),(x-.127,.435,.242),.034)
            p.box(black,x-.013,0,.781,.017,1.36,.018)
            p.box(nickel,x-.026,-.52,.809,.01,.23,.023)
            if hatch:
                p.tube(black,(deck-.033,.24,.92),(deck+.114,.05,1.091),.015,6)
                p.tube(black,(deck+.086,-.388,1.067),(deck+.144,.197,1.127),.013,5)
                p.box(black,roof1-.032,0,roof,.145,1.269,.043)
        plate=Parts()
        plate.box(black,0,.0,0,.553,.027,.143)
        plate.box(milk,0,-.015,0,.52,.008,.114)
        numbered(plate,['A207PO','T455CK','C091BT','K552MT','X729OE','A312PY','H822AC'][index]+' 78',(0,-.022,0),.089,black)
        z=.493 if s==1 else .635
        for f,slot in zip(plate.f,plate.indices):
            p.face(plate.mats[slot],[(x+s*(.071-v),s*u,z+h) for u,v,h in (plate.v[j] for j in f)])
    pos=(552+index*5,102.5+.45*index,0)
    obj=p.make(('ВАЗ-2109' if hatch else 'ВАЗ-2107')+' • '+str(index+1),fleet,pos)
    obj.rotation_euler.z=1.5 if hatch else -1.64
    obj['parking_id']=index+1
    weld(obj,.70)
    bevel=obj.modifiers.new('Радиусы • кромки','BEVEL')
    bevel.width=.008
    bevel.segments=2
    bevel.angle_limit=.91
    bevel.harden_normals=True

for i,color in enumerate(['832f29','325a4a','ded6bd','273f59','b99556','4b6671','847e75']):
    motor(i,color,i%3==1)

# The ground is a continuous riding surface. Only tall objects receive colliders.
contact=next(m for o in archive.objects if o.name.startswith('ВАЗ-') and o.dimensions.z<.002
             for m in o.data.materials if any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes))
def shade(p,x,y,w,d,h):
    p.face(contact,[(x+u*w*.5,y+v*d*.5,h) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]])

def path(p,m,a,b,width,h,scale=3):
    ax,ay=a
    bx,by=b
    length=hypot(bx-ax,by-ay)
    dx,dy=(by-ay)*width/(2*length),(ax-bx)*width/(2*length)
    corners=[(ax+dx,ay+dy,h),(bx+dx,by+dy,h),(bx-dx,by-dy,h),(ax-dx,ay-dy,h)]
    p.face(m,corners,
           [(0,0),(length/scale,0),(length/scale,width/scale),(0,width/scale)])
    if width>1:
        # Form a closed edge where the paving and planting beds meet the grass.
        for i,(x,y,_) in enumerate(corners):
            u,v,_=corners[(i+1)%4]
            p.face(m,[(x,y,h),(x,y,-.035),(u,v,-.035),(u,v,h)])

grounds=Parts()
lot=[(546.9,107.2),(549,83.8),(588.9,87.3),(586.9,110.7)]
grounds.face(asphalt,[(x,y,.042) for x,y in lot],[(x/4,y/4) for x,y in lot])
for i,(x,y) in enumerate(lot):
    a,b=lot[(i+1)%4]
    grounds.face(iron,[(x,y,.042),(x,y,-.04),(a,b,-.04),(a,b,.042)])
for i,obj in enumerate(fleet.objects):
    x,y,z=obj.location
    shade(grounds,x,y,2.9,5.67,.054)
    for dx in [-.76,.76]:
        for dy in [-1.22,1.22]:
            shade(grounds,x+dx,y+dy,.65,.95,.055)
    # Faded stall separators with gaps at the tyre paths.
    for u in (-1.24,1.24):
        for k in range(10):
            if rng.random()<.19: continue
            path(grounds,stone,(x+u,y-2.22+k*.47),(x+u-.026,y-1.785+k*.47),.068,.046,.73)
for x,y in [(560,100.51),(583.84,106.33)]:
    grounds.tube(iron,(x,y,.037),(x,y,.054),.352,32)
    grounds.tube(black,(x,y,.054),(x,y,.056),.307,32)
    for k in range(-5,6):
        w=sqrt(.292**2-(k*.052)**2)
        grounds.box(iron,x,y+k*.052,.058,w*2,.031,.003)
for i in range(34):
    x=547.32+i*1.16
    y=107.25+(x-547)*.089
    if 547.7<x<550: continue
    grounds.box(stone,x,y,.09,1.142,.177,.16)
grounds.make('Асфальт • водосток и парковочные места',fleet)

# Access paths from each landing to the existing road and footpath network.
paths=Parts()
path(paths,asphalt,(619.86,118.1),(613.4,191),2.72,.026)
path(paths,asphalt,(613.5,190),(594,191),2.48,.027)
for i,door in enumerate(o for o in housing.objects if o.get('block_size')):
    x,y,_=door.location
    if x<545:
        dst=(x,y-9.5)
    elif x<580:
        dst=(572.5,128.44)
    elif y>129:
        dst=(619.86-(y-118.1)*.088,y-.55)
    else:
        dst=(619-(y-81)*.13,y-.7)
    path(paths,stone,(x,y),dst,2.07,.037+i*.00042,2.44)
    shade(paths,x,y,4.35,3.8,.051)
paths.make('Подходы к парадным',housing)

# Smaller branches are rendered in Blender from the leaf model in sprig.py.
trunk=mineral('Ива • кора','bark_willow','dad2cd',.43)
birch=paint('Береста','c9c4ad',.88)
leaves=[finish('Крона • '+c,rgb(c),.88,0,inputs/'betula.png',alpha=True)
        for c in ('99b777','d7df95','a8c685')]
groundcover=mineral('Лужайка','aerial_grass_rock','dbceaa',0)
blades=[paint('Осока • '+c,c) for c in ('687438','889248','9a964c','55632d','41572c')]
def branch(p,a,b,r,t,m=trunk,sides=7):
    n=(b-a).normalized()
    u=n.orthogonal().normalized()
    v=n.cross(u)
    def radial(k):
        return u*cos(k*tau/sides)+v*sin(k*tau/sides)
    for i in range(sides):
        j,k=radial(i),radial(i+1)
        p.face(m,[a+j*r,a+k*r,b+k*t,b+j*t],
               [(i/sides,0),((i+1)/sides,0),((i+1)/sides,(a-b).length/2),(i/sides,(a-b).length/2)])

def spray(p,at,direction,size,mat):
    vec=direction.normalized()
    u=vec.orthogonal().normalized()
    t=rng.random()*tau
    side=(u*cos(t)+vec.cross(u)*sin(t))*size*.5
    mid=at+vec*size*.43
    bend=vec.cross(side)*.31
    stem=vec*size*.5
    p.face(mat,[mid-stem-side,mid-stem+side,mid+side+bend,mid-side+bend],[(0,0),(1,0),(1,.5),(0,.5)])
    p.face(mat,[mid-side+bend,mid+side+bend,mid+stem+side,mid+stem-side],[(0,.5),(1,.5),(1,1),(0,1)])

def tree(x,y,h,light=False):
    p=Parts()
    r=h*(.014 if light else .020)
    def core(t):
        return Vector((h*.023*sin(5*t),h*.028*t*t,h*t))
    for k in range(8):
        a,b=k/10,(k+1)/10
        branch(p,core(a),core(b),r*(1-a),r*(1-b),birch if light else trunk,10)
    if light:
        for i in range(60):
            t=rng.uniform(.016,.65)
            angle=rng.random()*tau
            rad=r*(1-t)*1.023
            dr=rng.uniform(.22,1.1)
            p.face(iron,[core(t)+Vector((rad*cos(u),rad*sin(u),z))
                    for u,z in [(angle,0),(angle+dr,.02),(angle+dr,.046),(angle,rng.uniform(.03,.135))]])
    for i in range(8):
        angle=i*tau/8
        branch(p,core(.024),Vector((.51*cos(angle),.51*sin(angle),-.055)),r*.84,.034)
    for i in range(17):
        angle=i*2.399+rng.uniform(-.31,.31)
        f=i/17
        a=core(.18+f*.55)
        radius=h*(.20 if light else .268)*(1-.65*f**3)*rng.uniform(.8,1.21)
        end=a+Vector((radius*cos(angle),radius*sin(angle),h*rng.uniform(.106,.195)))
        mid=a.lerp(end,.53)+Vector((0,0,.39))
        branch(p,a,mid,r*.4,r*.20)
        branch(p,mid,end,r*.22,.019)
        for j in range(5):
            phi=angle+(1 if j%2 else -1)*rng.uniform(.34,1.58)
            start=mid.lerp(end,j*.244)
            tip=start+Vector((cos(phi)*.81,sin(phi)*.81,rng.uniform(.11,.97)))
            branch(p,start,tip,.037,.01,sides=5)
            for k in range(6):
                theta=tau*rng.random()
                d=Vector((cos(theta),sin(theta),rng.uniform(-1.4 if light else -.65,1.45)))
                spray(p,tip.lerp(start,rng.random()*.91),d,rng.uniform(.095,.147)*h,
                      leaves[rng.choice([0,2]) if f<.52 else rng.choice([1,1,2])])
    shade(p,0,0,4.31,4.31,.021)
    obj=p.make('Берёза' if light else 'Липа',garden,(x,y,0),[2*r,2*r,h*.51])
    weld(obj,.92)

for i,(x,y,h) in enumerate([(551.6,81.7,10.8),(562.5,82.33,9.3),(571.2,82.92,12.2),
                             (585.7,82.8,8.35),(552.1,109.48,10.4),(563.1,110.7,12.85),
                             (580.46,113.38,11.3),(596.1,94.7,10.4),(606.2,102.2,12.88),
                             (622.4,131.1,8.96),(620.5,146.6,12.53),(619,165.1,11.47)]):
    tree(x,y,h,i%3!=1)

def verge(a,b,width,n):
    p=Parts()
    path(p,groundcover,a,b,width,.009,5.5)
    axis=Vector((b[0]-a[0],b[1]-a[1],0)).normalized()
    normal=Vector((-axis.y,axis.x,0))
    def point(t,shift):
        return Vector((a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,0))+normal*shift
    for i in range(n):
        pos=point((i+rng.random())/n,rng.uniform(-.32,.32)*width)
        h=rng.uniform(.46,1.2)
        for j in range(18):
            angle=j*2.399
            spray(p,pos,Vector((cos(angle),sin(angle),rng.uniform(.36,1.75))),h*rng.uniform(.8,1.54),leaves[j%3])
        shade(p,pos.x,pos.y,2.32,1.58,.015)
    for _ in range(n*53):
        pos=point(rng.random(),rng.uniform(-.49,.49)*width)
        mat=rng.choice(blades)
        for k in range(4):
            t=rng.random()*tau
            vec=Vector((cos(t),sin(t),0))
            base=pos+vec*.034
            p.face(mat,[base+axis*.011,base-axis*.011,base+vec*.118+Vector((0,0,rng.uniform(.064,.285)))])
    p.make('Подлесок • куртина',garden)
for a,b,w,n in [
    ((550,80.8),(561,81.7),2.45,12),((563.4,82.2),(577,83.5),2.25,10),
    ((584.4,83.25),(587.7,83.72),1.35,5),((550.2,109.96),(565.2,111.2),2.73,15),
    ((567.2,111.83),(584.52,113.6),2.6,14),((596.9,90.34),(598.34,97.32),2.2,7),
    ((626.9,130.3),(625.9,137.63),2.57,6),((625.3,141.1),(624,156.3),2.45,12),
    ((623.6,160.8),(622.3,176.8),2.28,13),((621.9,182.2),(621.56,189.84),2.6,5),
    ((549.6,128.88),(557.82,129.56),1.81,10),((563.29,129.84),(573.61,130.58),1.81,8)]:
    verge(a,b,w,n)


# The old painted artwork remains in UV0. A second UV set holds the physical
# concrete grain at real scale (never stretch one bump map across forty metres).
floor=next(o for o in park.objects if o.name.startswith('Plaza'))
# Subdivide the painted face only. Preserve all UVs and the separate rail cue.
bm=bmesh.new()
bm.from_mesh(floor.data)
quad=max(bm.faces,key=lambda f:f.calc_area())
bmesh.ops.subdivide_edges(bm,edges=list(quad.edges),cuts=79,use_grid_fill=True)
bm.to_mesh(floor.data)
bm.free()
floor.data.update()
detail=floor.data.uv_layers.new(name='Aggregate')
for loop in floor.data.loops:
    x,y,z=floor.data.vertices[loop.vertex_index].co
    detail.data[loop.index].uv=(x/2.6,y/2.6)
floor.data.uv_layers.active_index=0
floor.data.uv_layers[0].active_render=True
relief(floor.data.materials[0],'concrete_wall_004',.49,'Aggregate')
surface=Parts()
joint=paint('Герметик','666460',.92)
ply=paint('Фанера • грани','90613d')
deck=paint('Фанера • бук','d0ad88')
worn=mineral('Доска • скамьи','worn_planks','f6e1ba',0)
weathered=bpy.data.materials['Varnished birch'].copy()
weathered.name='Фанера • истёртый лак'
relief(weathered,'concrete_wall_004',.18)
weathered.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.47
for o in list(park.objects):
    x,y,z=o.location
    if o.name.startswith('Bench'):
        for j,m in enumerate(o.data.materials):
            if m.name=='Varnished birch':
                o.data.materials[j]=worn
        shade(surface,x,y,2.52,1.08,.063)
        for k in (-.67,.67):
            for d in (-.16,.16):
                surface.tube(zinc,(x+k,y+d,.074),(x+k,y+d,.103),.043,8)
    if o.name.startswith('Grass'):
        shade(surface,x,y,3.8,1.1,.063)
        for j in range(19):
            u=x+rng.uniform(-1.06,1.06)
            spray(surface,Vector((u,y,.536)),Vector((rng.uniform(-1,1),rng.uniform(-1,1),1)),.58,leaves[j%3])
    if not o.get('ride_type')=='bank':
        continue
    for j,m in enumerate(o.data.materials):
        if m.name=='Varnished birch': o.data.materials[j]=weathered
    p=Parts()
    flat=list(o['ride_profile'])
    profile=list(zip(flat[::2],flat[1::2]))
    half=o['ride_width']/2
    for (a,b),(c,d) in zip(profile,profile[1:]):
        if d>.45:
            for i in range(16):
                u=rng.uniform(-half+.08,half-.16)
                p.tube(iron,(c,u,d),(c,u+.07,d),.0248,10)
        for v in [-half+.19,0,half-.19]:
            w=.008 if not v else .003
            p.face(ply,[(a,v-w,b+.004),(c,v-w,d+.004),(c,v+w,d+.004),(a,v+w,b+.004)])
            for j in range(9):
                f=(j+.37)/9
                pos=a*(1-f)+c*f
                h=b*(1-f)+d*f
                p.tube(iron,(pos,v+.039,h),(pos,v+.039,h+.01),.014,6)
        for j in range(79):
            # Thin interrupted lines of wear on the most travelled patches.
            offset=rng.gauss(0,.51)
            if abs(offset)>half-.24: continue
            start=rng.uniform(.09,.85)
            points=[]
            for t,shift in [(start,0),(start+.115,.019),(start+.065,.030)]:
                points.append((a+(c-a)*t,offset+shift,b+(d-b)*t+.003))
            p.face(ply if j%5==1 else deck,points)
    for u,s in [(0,-1),(profile[-1][0],1)]:
        p.box(zinc,u+s*.051,0,.005,.209,half*2,.011)
        for j in range(12):
            v=half*(2*j-11)/12
            p.tube(iron,(u+s*.088,v,.007),(u+s*.088,v,.016),.015,6)
    p.make('Кромки • крепёж и следы досок',park,o.location)
    shade(surface,x+profile[-1][0]/2,y,profile[-1][0]*1.18,half*2.75,.061)
for y in [85.51,97.99]:
    for j in range(23):
        x=547.9+j*1.8
        surface.box(cement,x,y,.031,1.79,.139,.064)
for j in range(19):
    x=565.55+j*.408
    surface.box(iron,x,98.178,.046,.404,.18,.018)
    for k in range(8):
        surface.box(black,x+(k-3.5)*.047,98.178,.057,.024,.139,.006)
# Broken wheel arcs, hairline cracks, windblown leaves gathered at the edges.
for j in range(43):
    x,y=rng.uniform(548,587),rng.uniform(86,97.5)
    angle=rng.uniform(0,tau)
    width=rng.uniform(.002,.011)
    for k in range(rng.randint(3,14)):
        angle+=rng.uniform(-.63,.63)
        dx,dy=cos(angle)*.169,sin(angle)*.169
        path(surface,joint,(x,y),(x+dx,y+dy),width,.060)
        x,y=x+dx,y+dy
        if not (547.25<x<588.1 and 85.74<y<97.82): break
for j in range(342):
    x=rng.uniform(547.2,588.3)
    y=rng.choice([85.58,97.91])
    y+=(-1 if y>90 else 1)*min(3,rng.expovariate(1.97))
    t=rng.random()*tau
    d=rng.uniform(.032,.096)
    def litter(f,g,z):
        return (x+d*(cos(t)*f-sin(t)*g),y+d*(sin(t)*f+cos(t)*g),z)
    surface.face(rng.choice([gas,rust,blades[3],ply,deck]),[litter(-.5,0,.068),litter(.04,-.35,.063),
                 litter(.77,0,.078),litter(.04,.31,.069)])
surface.make('Площадка • бетон, трап и листва',park)
# Two banks of hooded floodlights mounted outside the rolling lines.
for x,y,turn in [(557.27,83.8,pi),(584.7,99.44,0)]:
    p=Parts()
    p.tube(iron,(0,0,.05),(0,0,.88),.17,10,.126)
    p.tube(zinc,(0,0,.86),(0,0,7.77),.101,10,.066)
    p.box(iron,0,0,7.52,1.46,.096,.092)
    for s in (-1,1):
        p.box(iron,s*.41,0,7.86,.64,.24,.46)
        p.box(black,s*.41,-.11,7.85,.56,.11,.39)
        p.box(lamp,s*.41,-.166,7.85,.503,.023,.34)
        for k in range(5):
            p.box(zinc,s*.41,-.184,7.85+(k-2)*.061,.511,.022,.018)
        p.box(iron,s*.41,-.176,8.094,.668,.276,.037)
        p.tube(iron,(s*.59,0,7.52),(0,0,7.07),.026)
    obj=p.make('Мачта • галоген',park,(x,y,0),[.25,.25,7.76])
    obj.rotation_euler.z=turn

def viewpoint(name,eye,aim,lens):
    cam=link(name,bpy.data.cameras.new(name),bpy.data.collections['00  Камеры и освещение'],eye)
    cam.rotation_euler=(Vector(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    cam.data.clip_end=1600
    return cam
sc.camera=viewpoint('Двор • над доской',(547.48,92.49,1.4),(559,95.3,1.51),26)
viewpoint('Двор • парковка',(553.2,98.1,1.37),(558.7,103,1.05),32)
viewpoint('Двор • парадная',(612,149,1.6),(625.1,157,2.51),30)
viewpoint('Двор • линия',(561,89,1.15),(570,94,1.55),25)
probe=viewpoint('Двор • отражения',(559.5,100,1.58),(559.5,101,1.58),24)
probe.data.type='PANO'
probe.data.panorama_type='EQUIRECTANGULAR'
# Orient the bright hemisphere of the HDR dome toward the existing afternoon sun.
import numpy as np
sky=bpy.data.images.load(str(inputs/'sunflowers_puresky_2k.hdr'))
w,h=sky.size
pixels=np.empty(w*h*4,dtype=np.float32)
sky.pixels.foreach_get(pixels)
level=pixels.reshape(h,w,4)[:,:,:3].mean(axis=-1)
v,u=np.unravel_index(level.argmax(),level.shape)
azimuth=pi*(1-2*u/w)
nodes=sc.world.node_tree.nodes
wire=sc.world.node_tree.links.new
env=nodes.new('ShaderNodeTexEnvironment')
env.image=sky
env.location=(-610,30)
rotate=nodes.new('ShaderNodeMapping')
rotate.location=(-925,20)
rotate.inputs['Rotation'].default_value.z=azimuth-atan2(-.76,-.48)
coord=nodes.new('ShaderNodeTexCoord')
coord.location=(-1170,35)
wire(coord.outputs['Generated'],rotate.inputs['Vector'])
wire(rotate.outputs['Vector'],env.inputs['Vector'])
bg=nodes.get('Background')
wire(env.outputs[0],bg.inputs['Color'])
bg.inputs['Strength'].default_value=.63/max(.001,float(np.median(level[int(h*.6):])))
bpy.data.objects['Солнце'].data.energy=2.62
sc.cycles.samples=20
sc.cycles.transparent_max_bounces=24
sc.view_settings.exposure=-.33
sc.cycles.max_bounces=5
sc.cycles.adaptive_threshold=.055
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.camera=sc.camera
            space.shading.use_scene_world=True
            space.shading.use_scene_lights=True
# The real-time renderer has no secondary bounces. Paint the sheltered
# recesses and the foot of the walls on the web meshes, retaining the
# full-resolution physically lit materials for Cycles.
marks=[(o.location.x,o.location.y,o['block_size'][0]/2,o['block_size'][1]/2)
       for o in park.objects if o.get('block_size')]
def baked_gain(obj,co):
    x,y,z=co
    if obj==floor:
        gain=.914+.036*sin(x*1.8+y*.74)+.03*cos(y*4.3-x)
        edge=min(x-547,588.4-x,y-85.5,98-y)
        gain-=.28*exp(-max(edge,0)*2.1)
        for u,v,h,d in marks:
            ds=max(0,abs(x-u)-h)**2+max(0,abs(y-v)-d)**2
            gain-=.54*exp(-3.3*ds)
        return gain
    if obj.get('frontage'):
        gain=.91+.047*sin(x*3.1)+.04*sin(x*1.4+z*.37)
        if y>-.2: gain*=.71
        if y<-.48 and z%3.04<.14: gain*=.7
        return gain*(1-.59*exp(-z*1.8))
    if obj.get('parking_id'):
        return min(1,.34+max(0,z-.28)*1.13)
    if obj.get('block_size') and obj.name.startswith('Парадная'):
        return .96-.42*exp(-max(0,z)*2)-.33*max(0,y+.34)
    if obj.name.startswith(('Берёза','Липа')):
        return .44+.53*min(1,z/10)+.06*cos(x*3+y*2)
    return min(.92,.44+.67*max(0,z))
for o in [floor,*housing.objects,*garden.objects,*[item for item in fleet.objects if item.get('parking_id')]]:
    mesh=o.data
    layer=mesh.color_attributes.new(name='Ambient',domain='POINT',type='BYTE_COLOR')
    shade_data=np.empty((len(mesh.vertices),4),dtype='f')
    shade_data[:,3]=1
    for i,vert in enumerate(mesh.vertices):
        strength=max(.15,min(1,baked_gain(o,vert.co)))
        shade_data[i,:3]=(strength,strength,strength)
    layer.data.foreach_set('color',shade_data.ravel())
    mesh.color_attributes.active_color=layer
sc['courtyard']='Есенина / 07'
bpy.ops.object.select_all(action='DESELECT')
# Pack once, at native resolution. Keep normal maps in raw channel space.
with TemporaryDirectory() as tmp:
    encoder=bpy.data.scenes.new('Web textures')
    encoder.render.image_settings.file_format='JPEG'
    encoder.render.image_settings.color_mode='RGB'
    for image in list(bpy.data.images):
        if not image.name.endswith(('_diff_1k.jpg','_nor_gl_1k.jpg')):
            continue
        normal=image.name.endswith('_nor_gl_1k.jpg')
        encoder.view_settings.view_transform='Raw' if normal else 'Standard'
        encoder.render.image_settings.quality=89 if normal else 81
        file=Path(tmp)/image.name
        image.save_render(str(file),scene=encoder)
        proxy=bpy.data.images.load(str(file))
        proxy.colorspace_settings.name=image.colorspace_settings.name
        image.user_remap(proxy)
        bpy.data.images.remove(image)
        proxy.name=file.name
        proxy.pack()
    bpy.data.scenes.remove(encoder)
bpy.ops.file.pack_all()
for img in bpy.data.images:
    if img.packed_file:
        img.filepath_raw='//textures/'+Path(img.filepath).name
        for packed in img.packed_files:
            packed.filepath=img.filepath_raw
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True)
print('Saved courtyard', output, len(court.all_objects),'street objects')
