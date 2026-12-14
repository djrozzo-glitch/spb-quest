"""One shop rebuilt on its map footprint and two residential frontages at the first spot."""
import json
from math import atan2, hypot
from random import Random
import bpy
from district import ASSETS, collection
from kit import Parts, paint


def frontages():
    district = json.loads((ASSETS.parent/'osm.json').read_text())
    footprints = {b['id']:b['rings'][0] for b in district['buildings']}
    street = bpy.data.collections['Street']
    shop = collection('Видеопрокат',street)
    balcony = collection('Лоджии • Есенина',street)
    ink = paint('Petrol blue','173448',.42,.19)
    amber = paint('Signal orange','eb5926',.55,.16)
    ivory = paint('Ivory enamel','e7dec3',.52,.23)
    roof = paint('Zinc','566065',.56,.33)
    base = paint('Polished aggregate','797575')
    cases = paint('Tape racks','ffffff',.24,.15,932)
    marquee = paint('Прокат • вывеска','ffffff',.59,texture=930)
    poster = paint('Ночная линия • афиша','ffffff',texture=931)
    glass = paint('Smoke glass','4c636b',.21,.13)
    for m in [marquee,poster]:
        shader=m.node_tree.nodes.get('Principled BSDF')
        source=shader.inputs['Base Color'].links[0].from_socket
        m.node_tree.links.new(source,shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value=.31
    key='way/1355664117'
    a,b,c,d=footprints[key][:4]
    # The original house is kept in a disabled backup collection.
    old=next(h for h in bpy.data.objects if h.get('osm_id')==key)
    archive=collection('91  Исходный павильон')
    archive.hide_render=archive.hide_viewport=True
    for target in list(old.users_collection):
        target.objects.unlink(old)
    archive.objects.link(old)
    old['source_id']=key
    del old['osm_id']
    x,y=(a[0]+c[0])/2,-(a[1]+c[1])/2
    w=hypot(b[0]-a[0],b[1]-a[1])*.5
    d=hypot(c[0]-b[0],c[1]-b[1])*.5
    shopfront=Parts()
    p=shopfront
    p.box(base,0,0,.19,2*w,2*d,.38)
    p.box(ink,0,0,1.58,2*w-.09,2*d-.09,2.50)
    p.box(roof,0,0,3.54,2*w+.42,2*d+.44,.16)
    p.box(amber,0,0,3.436,2*w+.38,2*d+.41,.06)
    p.box(ink,0,0,3.02,2*w+.30,2*d+.31,.78)
    for side in [-1,1]:
        p.box(amber,0,side*d,2.50,2*w+.22,.77,.075)
        p.box(amber,side*w,0,2.50,.77,2*d+.24,.075)
        p.box(ivory,0,side*(d+.31),2.445,2*w,.07,.045)
        p.box(ivory,side*(w+.31),0,2.445,.07,2*d,.045)
        for t in [-1,1]:
            p.box(amber,t*w,side*d,1.46,.13,.13,2.27)
        xx=(w+.158)*side
        yy=(d+.165)*side
        def end(u,z,depth=.0):
            return (xx+side*depth,u*side,z)
        def long(u,z,depth=.0):
            return (-u*side,yy+side*depth,z)
        for point,length in [(end,d),(long,w)]:
            p.face(marquee,[point(-length,2.66),point(length,2.66),point(length,3.394),point(-length,3.394)])
        for k in range(3):
            u=(k-1)*1.31
            p.face(poster if k==1 else cases,[end(u-.589,.49,-.125),end(u+.589,.49,-.125),
                   end(u+.589,2.27,-.125),end(u-.589,2.27,-.125)])
        for k in range(4):
            p.box(ivory,side*(w+.07),1.31*(k-1.5),1.43,.1,.064,2.06)
        for k in [-1,1]:
            p.box(ivory,side*(w+.05),0,1.38+k*.93,.1,4.01,.058)
            p.box(ivory,2.1*k,side*(d+.065),1.39,3.02,.08,1.93)
            p.face(cases,[long(2.1*k+u,z,-.052) for u,z in [(-1.45,.49),(1.45,.49),(1.45,2.29),(-1.45,2.29)]])
            p.box(ink,2.1*k,side*(d+.124),1.39,.06,.04,1.82)
        p.box(amber,0,side*d,1.2,1.16,.11,2.32)
        p.box(glass,0,side*(d+.063),1.37,1.01,.025,1.79)
        p.box(ivory,.36,side*(d+.12),1.07,.041,.087,.44)
        p.box(base,0,side*(d+.13),.082,1.51,.35,.144)
    obj=p.make('Видеопрокат • 2007',shop,(x,y,0))
    obj.rotation_euler.z=atan2(a[1]-b[1],b[0]-a[0])
    obj['osm_id']=key

    # Window centres measured in the original bay grid on the two west walls.
    rng=Random(127)
    panes=[paint('Glazing '+s,s,.27,.12) for s in ['63808d','4c5a5e','90a6a8','455760','33444f']]
    shields=[paint('Parapet '+s,s) for s in ['e3d6c6','aa785d','d0cfc4','ccc3ad','94a7a5']]
    for key,first,last,levels,units,centres in [
            ('way/23375691',11,12,10,20,[1.5,4.5,8.5,11.5,15.5,18.5]),
            ('way/105584194',22,24,12,5,[1.5,3.5])]:
        a=footprints[key][first]
        b=footprints[key][last]
        step=hypot(a[0]-b[0],a[1]-b[1])/units
        floor=(levels*2.98+.68)/levels
        p=Parts()
        for u in centres:
            k=u*step
            for n in range(1,levels):
                h=n*floor+.04
                p.box(base,k,.49,h,2.78,1.025,.16)
                p.box(rng.choice(shields),k,.97,h+.53,2.74,.084,.96)
                p.box(ivory,k,.97,h+1.04,2.84,.12,.064)
                closed=rng.random()>.29
                for sign in [-1,1]:
                    p.box(ivory,k+sign*1.35,.49,h+.57,.076,.95,1.01)
                    p.box(roof,k+sign*1.35,.96,h+1.5,.057,.063,2.9)
                    if closed:
                        p.box(rng.choice(panes),k+sign*1.35,.49,h+1.99,.052,.95,1.89)
                if closed:
                    for idx in range(4):
                        p.box(rng.choice(panes),k+(idx-1.5)*.665,.953,h+1.99,.647,.04,1.88)
                        p.box(ivory,k+(idx-2)*.665,.98,h+1.99,.041,.054,1.92)
                    p.box(ivory,k,.98,h+2.56,2.65,.054,.037)
                else:
                    for idx in range(9):
                        p.box(roof,k+(idx-4)*.31,1.03,h+.53,.032,.025,.94)
            p.box(roof,k,.49,levels*floor+.01,2.9,1.12,.14)
        obj=p.make('Лоджии • '+key,balcony,(a[0],-a[1],0))
        obj.rotation_euler.z=atan2(a[1]-b[1],b[0]-a[0])
