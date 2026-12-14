"""Add the south courtyard to the packed Esenina scene, without reimporting the city."""
import json
import sys
from math import atan2, cos, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).parent))
from district import ASSETS, collection, link
from kit import Parts, paint

destination = Path(sys.argv[-1]).resolve()
name = 'Южный двор • 13 и 15'
if destination.exists() or name in bpy.data.collections or 'Есенина • июль' not in bpy.data.collections:
    raise ValueError('Start from the Esenina scene and choose a new output file')
court = collection(name, bpy.data.collections['Street'])
housing = collection('Входные группы', court)
garden = collection('Палисадники', court)
ground = collection('Дорожки от дверей', court)
rng = Random(150013)
data = json.loads((ASSETS.parent/'osm.json').read_text())
buildings = {b['id']:b for b in data['buildings']}
materials = bpy.data.materials
stone = materials['Ступени • отсев']
cement = materials['Торец • бетон']
dark = materials['Панель • цоколь']
zinc = materials['Оцинковка']
iron = materials['Тёмная сталь']
cream = materials['Старая эмаль']
black = materials['EPDM • уплотнитель']
blue = materials['Домовой знак']
light = materials['Свет под козырьком']
shadow = bpy.data.objects['Подходы к парадным'].data.materials[-1]
leaf = [materials['Крона • '+c] for c in ('99b777','a8c685','d7df95')]
doors = [materials['Дверь • хвоя'],paint('Дверь • индиго','37566b',.52,.24),
         materials['Сурик'],paint('Дверь • полынь','536359',.5,.31)]
accent = paint('Двор • подсолнух','fbc644')
brick = materials['Панель • кирпич']
soil = materials['Лужайка']

def world(at):
    return Vector((at[0],-at[1],0))

def tint(mesh, value):
    layer = mesh.color_attributes.new(name='Ambient',domain='POINT',type='BYTE_COLOR')
    for v in mesh.vertices:
        k = max(.13,min(1,value(*v.co)))
        layer.data[v.index].color = (k,k,k,1)
    mesh.color_attributes.active_color = layer

def plaque(p, text, x,y,z, size):
    curve=bpy.data.curves.new('Номер','FONT')
    curve.body, curve.size, curve.resolution_u = text,size,3
    curve.align_x=curve.align_y='CENTER'
    item=link('Номер',curve,housing)
    mesh=bpy.data.meshes.new_from_object(item.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        p.face(cream,[(x+mesh.vertices[i].co.x,y,z+mesh.vertices[i].co.y) for i in tri.vertices])
    bpy.data.objects.remove(item,do_unlink=True)
    bpy.data.curves.remove(curve)
    bpy.data.meshes.remove(mesh)

def entry(label,no,wall,yaw,finish,narrow=False):
    # Local +X follows the facade, -Y faces into the courtyard. Pivot is the
    # centre of the landing for the browser's rotated collision box.
    p=Parts()
    w=1.19 if narrow else 1.42
    depth=1.82 if narrow else 2.08
    half=depth/2
    p.box(dark,0,.39,.148,w*2,depth-.76,.30)
    for k in range(2):
        p.box(stone,0,-half+.19+.38*k,.062+.075*k,w*2+.02,.38,.139+.15*k)
        p.box(zinc,0,-half+.026+.38*k,.130+.15*k,w*2,.048,.01)
    p.box(stone,0,.395,.311,w*2+.05,depth-.75,.065)
    p.box(cement,0,half-.038,1.42,2*w-.1,.139,2.77)
    p.box(black,0,half-.116,1.42,1.77,.06,2.26)
    for x,width in [(-.55,.50),(.263,1.083)]:
        p.box(finish,x,half-.168,1.415,width,.073,2.15)
        for z,h in [(1.072,1.222),(2.047,.486)]:
            p.box(iron,x,half-.21,z,width-.086,.034,h)
            p.box(finish,x,half-.231,z,width-.138,.019,h-.056)
        p.box(zinc,x,half-.218,.425,width-.063,.026,.13)
    for z in [1.035,1.397]:
        p.tube(zinc,(-.10,half-.24,z),(-.10,half-.346,z),.019,7)
    p.tube(zinc,(-.10,half-.346,1.035),(-.10,half-.346,1.397),.022,8)
    p.box(black,-.55,half-.25,1.543,.192,.046,.319)
    p.box(zinc,-.55,half-.279,1.622,.142,.014,.068)
    for i in range(3):
        for j in range(4):
            p.box(cream,-.59+.04*i,half-.28,1.553-.04*j,.023,.012,.02)
    # Address, lamps and a small notice board on the jamb.
    p.box(blue,0,half-.15,2.602,1.14,.067,.201)
    plaque(p,str(no),0,half-.19,2.6,.176)
    p.box(blue,w-.243,half-.144,2.241,.474,.068,.333)
    plaque(p,label,w-.243,half-.185,2.238,.243)
    if not narrow:
        p.box(iron,-1.137,half-.14,1.64,.473,.06,.70)
        for j in range(7):
            p.box(rng.choice([cream,brick,accent]),rng.uniform(-1.27,-1),half-.175-j*.004,
                  rng.uniform(1.412,1.846),.138,.004,.211)
    p.box(cement,0,-.076,2.829,2*w+.28,depth+.19,.164)
    p.box(finish,0,-.086,2.929,2*w+.35,depth+.216,.062)
    p.box(zinc,0,-half-.2,2.875,2*w+.37,.05,.106)
    p.box(iron,0,-.084,2.733,.49,.21,.066)
    p.box(light,0,-.084,2.686,.425,.17,.045)
    for side in (-1,1):
        x=side*(w-.094)
        p.tube(iron,(x,half-.14,2.064),(x,-half-.06,2.75),.032,8)
        for y in (half-.42,-half+.85):
            p.tube(iron,(x,y,.29),(x,y,1.231),.027,8)
        p.tube(iron,(x,half-.42,1.231),(x,-half+.85,1.231),.032,8)
        p.tube(iron,(x,-half+.85,1.231),(x,-half+.095,.963),.032,8)
        p.tube(iron,(x,-half+.095,.963),(x,-half+.095,.104),.024,8)
    p.face(shadow,[(a*w*1.52,b*depth*.96,.047) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]])
    obj=p.make('Парадная '+label+' • юг '+str(no),housing,
               wall+Vector((sin(yaw)*half,-cos(yaw)*half,0)),[w*2+.02,depth,2.97])
    obj.rotation_euler.z=yaw
    obj['south_entry']=label+'-'+str(no)
    tint(obj.data,lambda x,y,z:.95-.32*max(0,y)-.25*(z<.35)-.16*(z>2.42 and z<2.77))
    return obj

# Stay below the road surface at the seam. Shoot a ray from each side of the
# landing so even the oblique junctions meet the edge of the service road.
roads=[]
for line in data['lines']:
    if line['kind']!='road': continue
    for a,b in zip(line['points'],line['points'][1:]):
        if max(a[0],b[0])<520 or min(a[0],b[0])>710 or min(a[1],b[1])>160 or max(a[1],b[1])<10: continue
        a,b=world(a),world(b)
        axis=(b-a).normalized()
        roads.append((a,axis,Vector((-axis.y,axis.x,0)),(b-a).length,line['width']/2))

def road_hit(origin,vec):
    best=100
    for a,u,v,length,half in roads:
        lo,hi=0.,100.
        for axis,left,right in [(u,0,length),(v,-half,half)]:
            shift=(origin-a).dot(axis)
            run=vec.dot(axis)
            if abs(run)<1e-7:
                if not left<=shift<=right: hi=-1
                continue
            l,r=sorted(((left-shift)/run,(right-shift)/run))
            lo=max(lo,l)
            hi=min(hi,r)
        if hi>=lo: best=min(best,lo)
    return best

paths=[]
def connect(item,wall,along,out):
    p=Parts()
    half=1.01
    total=0.
    # The door in the return wall opens sideways, into the preceding walk.
    # Dog-leg away from the adjacent steps instead of continuing into a wall.
    turn=item['south_entry']=='13-6'
    if turn:
        prev,edge,front,_=paths[-1]
        assert along.dot(front)<-.999 and out.dot(edge)>.999
        join=((prev-wall).dot(edge)-.88)/out.dot(edge)
        offset=(wall-prev).dot(front)-3.7
    else:
        offset=0.
    # Split the path into slabs, with a tucked-in lip at the join.
    for i in range(4):
        left,right=half*(i/2-1),half*((i+1)/2-1)
        ends=[join,join] if turn else [road_hit(wall+along*w,out)+.16 for w in (left,right)]
        assert all(3.1<e<29 for e in ends), (item.name,ends)
        total=max(total,*ends)
        start=1.58
        rows=max(2,round((sum(ends)*.5-start)/1.07))
        for j in range(rows):
            pts=[]
            for w,l,t in [(left,ends[0],j),(left,ends[0],j+1),(right,ends[1],j+1),(right,ends[1],j)]:
                d=start+(l-start)*t/rows
                pts.append((w+offset*t/rows,-d,.042 if turn else .036))
            p.face(stone,pts,[(x*.63,y*.63) for x,y,z in pts])
            if not turn and i in (0,3):
                u=left if not i else right
                dist=ends[0] if not i else ends[1]
                width=(dist-start)/rows
                if item['south_entry']=='13-5' and i==0 and 2.2 < start+width*(j+.5) < 5.2:
                    continue
                p.box(cement,u,-start-width*(j+.5),.012,.094,width-.012,.058)
    if not turn:
        for k in range(1,round(total-2)):
            p.box(dark,0,-(k+1.6),.037,1.94,.008,.001)
    path=p.make('Подход • '+item['south_entry'],ground,wall)
    path.rotation_euler.z=item.rotation_euler.z
    path['south_walk']=item['south_entry']
    path['walk_end']=[offset,total]
    paths.append((wall,along,out,total))
    print(item['south_entry'],tuple(round(x,2) for x in wall),round(total,2))

# Bay numbers are from the game's ground-floor atlas on these OSM edges.
for label,key,runs in [
    ('15','way/23156958',[(14,24,[22,18,14,10,6,2]),(15,4,[1])]),
    ('13','way/23156943',[(3,5,[1]),(4,3,[0]),(6,3,[2]),(8,3,[0]),(11,3,[1]),(12,1,[0]),(14,5,[2])])]:
    no=0
    ring=buildings[key]['rings'][0]
    for index,count,bays in runs:
        a,b=world(ring[index-1]),world(ring[index])
        axis=(a-b).normalized()
        outward=Vector((axis.y,-axis.x,0))
        for k in bays:
            no+=1
            wall=a.lerp(b,(k+.5)/count)
            narrow=label=='13' and index in (4,6,8,12)
            obj=entry(label,no,wall,atan2(axis.y,axis.x),doors[(no//2+int(label))%4],narrow)
            connect(obj,wall,axis,outward)

# The inherited kicker had its run-up against a wall at no. 13. Keep the
# original mesh, jump profile and width, aiming down the lawn instead.
bank,=[o for o in bpy.data.collections['Skate'].all_objects
       if o.get('ride_type')=='bank' and
       any((o.location-world(at)).length<.1 for at in [(565,78),(603,94.4)])]
bank.location.x,bank.location.y=603.,-94.4

# Pave the run from the service road to the walk at no. 15. Tuck both
# ends underneath those surfaces. Keep the centre line free for landing.
track=Parts()
west=world((592.7,93.8))
east,_,direction,_=paths[6]
def ends(y):
    a=west.x-(y-west.y)*25.2/26.6
    b=east.x+(y-east.y)*direction.x/direction.y
    return a,b

for i in range(8):
    y=-96.6+i*.55
    a,b=ends(y)
    c,d=ends(y+.55)
    pts=[(a,y,.032),(b,y,.032),(d,y+.55,.032),(c,y+.55,.032)]
    track.face(materials['Двор • асфальт'],pts,[(x*.27,t*.27) for x,t,z in pts])
ochre=paint('Разметка • охра','eeb850')
teal=paint('Разметка • бирюза','389995')
for side in [-1,1]:
    y=-94.4+side*1.98
    left,right=ends(y)
    # Patched edging and a pair of nested V's in the direction of the bank.
    for i in range(9):
        x=left+3.12+i*(right-left-5.3)/9
        track.box(teal if 2<i<6 else cream,x,y,.034,(right-left-5.3)/9-.028,.081,.003)
    for x in [600.31,601.16,602.01]:
        quad=[(x,-94.4+side*1.16,.035),(x+.36,-94.4+side*1.16,.035),
              (x+1,-94.4,.035),(x+.64,-94.4,.035)]
        track.face(ochre if x>601 else cream,quad[::-1] if side==1 else quad)
track.make('Разгон • 15',ground)

# Keep the tree meshes shared with Esenina, including the trunk colliders.
def place(source,at,yaw,scale=1.):
    obj=source.copy()
    garden.objects.link(obj)
    obj.location=at
    obj.rotation_euler.z=yaw
    obj.scale=(scale,scale,scale)
    return obj

def point(index,shift,depth):
    origin,along,out,_=paths[index]
    return origin+along*shift+out*depth

def tree(pos,i):
    for origin,along,out,dist in paths:
        d=pos-origin
        assert abs(d.dot(along))>2 or not -1<d.dot(out)<dist+1, pos
    for a,u,v,length,half in roads:
        assert abs((pos-a).dot(v))>half+1 or not -1<(pos-a).dot(u)<length+1, pos
    source=bpy.data.objects[('Берёза','Липа','Берёза.002','Липа.002')[i%4]]
    plant=place(source,pos,rng.uniform(0,tau),rng.uniform(.77,1.04))
    plant['south_tree']=True

for i,at in enumerate([point(j,6.1+sin(j*3.4),5.6+cos(j*2.7)) for j in range(5)] +
                      [point(8,5.9,3.8),point(10,-5.7,3.95),point(13,5.6,4.4),
                       point(6,5.1,5.8),point(6,-5.5,8.2),world((593,81.4))]):
    tree(at,i)

# Three irregular beds of spirea, sedge and summer flowers. Reuse each
# patch along the facades; leave windows, steps and the central line open.
grasses=[materials['Осока • '+c] for c in ('889248','41572c','687438','9a964c')]
flowers=[cream,accent,paint('Двор • флокс','ec817c')]
def planting(index):
    p=Parts()
    p.face(soil,[(x,y,.011) for x,y in [(-1.73,-.69),(1.73,-.69),(1.73,.69),(-1.73,.69)]],
           [(0,0),(1.8,0),(1.8,.72),(0,.72)])
    p.face(shadow,[(x,y,.014) for x,y in [(-2,-1),(2,-1),(2,1),(-2,1)]])
    for n in range(5):
        h=rng.uniform(.51,1.08)
        base=Vector((-1.29+n*.625,rng.uniform(-.1,.26),.05))
        for j in range(28):
            t=j*2.399
            direction=Vector((cos(t),sin(t),rng.uniform(.45,2.4))).normalized()
            end=base+direction*h*rng.uniform(.66,1.25)
            w=Vector((-sin(t),cos(t),rng.uniform(-.46,.46)))*.32*h
            mid=base.lerp(end,.53)+Vector((0,0,.12))
            p.face(leaf[j%3],[base-w,base+w,mid+w,mid-w],[(0,0),(1,0),(1,.5),(0,.5)])
            p.face(leaf[j%3],[mid-w,mid+w,end+w,end-w],[(0,.5),(1,.5),(1,1),(0,1)])
    petal=flowers[index]
    for j in range(125):
        x,y=rng.uniform(-1.68,1.68),rng.uniform(-.66,.61)
        pos=Vector((x,y,.019))
        for k in range(4):
            t=rng.random()*tau
            w=Vector((sin(t),-cos(t),0))*.016
            end=pos+Vector((cos(t)*.12,sin(t)*.12,rng.uniform(.14,.37)))
            p.face(rng.choice(grasses),[pos-w,pos+w,end])
        if y>-.31: continue
        tip=pos+Vector((.032,.04,rng.uniform(.2,.44)))
        p.face(grasses[1],[pos-w,pos+w,tip])
        for k in range(6):
            t=k*tau/6
            w=Vector((sin(t),-cos(t),0))*.022
            v=tip+Vector((cos(t)*.066,sin(t)*.066,.022))
            p.face(petal,[tip-w*.24,v+w,v-w,tip+w*.24])
    obj=p.make('Спирея и цветы',garden)
    tint(obj.data,lambda x,y,z:.34+z*.83)
    return obj

beds=[planting(i) for i in range(3)]
positions=[(k,d,2.05) for k in range(5) for d in (3.98,8.54)]
positions += [(6,-3.18,2.05),(8,5.3,1.91),(9,4.72,2.6),(10,-4.24,2.06),
              (10,-8.69,2.16),(13,4.3,2.21),(13,-3.56,2.16)]
for i,(k,d,h) in enumerate(positions):
    axis=paths[k][1]
    src=beds[i%3]
    at=point(k,d,h)
    yaw=atan2(axis.y,axis.x)
    if i<3:
        src.location=at
        src.rotation_euler.z=yaw
    else:
        place(src,at,yaw,rng.uniform(.86,1.09))

assert all(im.packed_file for im in bpy.data.images if im.source=='FILE')
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True)
