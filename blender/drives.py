"""One-time modelling pass on the south-yard file. Run node blender/drives.mjs first."""
import json
import sys
from pathlib import Path
from math import atan2
import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).parent))
from district import ROOT, collection, link
from kit import Parts, paint

destination = Path(sys.argv[-1]).resolve()
name = 'Сквозные проезды'
if destination.exists() or name in bpy.data.collections or 'Южный двор • 13 и 15' not in bpy.data.collections:
    raise ValueError('Use the scene with the southern yard and a fresh output path')
drives = json.loads((ROOT/'dist/drives.json').read_text())
frames = collection(name,bpy.data.collections['Street'])
# The game generates the walls, road and ceiling from the same data in world.ts.
# These scene-only meshes keep the full Blender model usable for stills.
shells = collection('Проезды • стены и покрытие')
m = bpy.data.materials
base = m['Панель • цоколь']
stone = m['Торец • бетон']
cream = m['Панель • песок']
iron = m['Тёмная сталь']
zinc = m['Оцинковка']
enamel = m['Старая эмаль']
blue = m['Домовой знак']
glow = m['Свет под козырьком']
gold = m['Двор • подсолнух']
black = m['EPDM • уплотнитель']
bands = [m['Дверь • хвоя'],m['Сурик'],m['Дверь • индиго']]
houses = {o['osm_id']:o for o in bpy.data.objects if o.get('osm_id')}
overlay = bpy.data.objects['Фасад 12B • 22']
up = Vector((0,0,1))

def point(at):
    return Vector((at[0],-at[1],0))

def cut(obj,origin,u,v,length,w,cap):
    # Clip the existing triangles in local space so UVs, per-corner tints
    # and the hand-modelled balconies upstairs survive the edit.
    inv = obj.matrix_world.inverted()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    remain = list(bm.faces)
    for normal,offset in [(up,cap),(u,length),(-u,0),(v,w),(-v,w)]:
        n = (obj.matrix_world.to_3x3().transposed() @ normal).normalized()
        at = inv @ (origin+normal*offset)
        geom = set()
        for f in remain:
            dist = [(p.co-at).dot(n) for p in f.verts]
            if min(dist)<-.0001 and max(dist)>.0001:
                geom.add(f)
                geom.update(f.edges)
                geom.update(f.verts)
        if geom:
            bmesh.ops.bisect_plane(bm,geom=list(geom),dist=.00003,plane_co=at,plane_no=n)
        # Re-evaluate the clipped region after every split. Wall panels can be
        # disconnected triangle soups, not closed solids suitable for booleans.
        remain = []
        for face in bm.faces:
            x = obj.matrix_world @ face.calc_center_median()-origin
            if (x.z<cap and (normal==up or x.dot(u)<length)
                and (normal in (up,u) or x.dot(u)>0)
                and (normal in (up,u,-u) or x.dot(v)<w)
                and (normal!=-v or x.dot(v)>-w)):
                remain.append(face)
    if not remain:
        raise ValueError('Nothing cut in '+obj.name)
    bmesh.ops.delete(bm,geom=remain,context='FACES')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

# Reusable glyphs for the enamel plates. Bake into each frame mesh.
numbers = {}
def number(text):
    if text not in numbers:
        font=bpy.data.curves.new('Номер','FONT')
        font.body, font.size, font.resolution_u = text,.355,3
        font.align_x=font.align_y='CENTER'
        item=link('Номер',font,frames)
        mesh=bpy.data.meshes.new_from_object(item.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        mesh.calc_loop_triangles()
        numbers[text]=[[mesh.vertices[i].co.copy() for i in tri.vertices] for tri in mesh.loop_triangles]
        bpy.data.objects.remove(item,do_unlink=True)
        bpy.data.curves.remove(font)
        bpy.data.meshes.remove(mesh)
    return numbers[text]

def build(d,index):
    origin=point(d['from'])
    delta=point(d['to'])-origin
    length=delta.length
    u=delta.normalized()
    v=up.cross(u)
    yaw=atan2(u.y,u.x)
    w,cap=d['width']/2,d['height']
    left,axis,right=d['cuts']
    key=d['building']
    cut(houses[key],origin,u,v,length,w,cap)
    # This particular route also crosses the WEB layer at Esenina.
    west=key=='way/105584194' and d['drive']=='road'
    if west:
        cut(overlay,origin,u,v,length,w,cap)
    p=Parts()
    shell=Parts()
    road=m['Двор • асфальт'] if d['drive']!='footway' else stone
    shell.face(road,[(0,-w,.036),(length,-w,.036),(length,w,.036),(0,w,.036)],
               [(0,0),(length/4,0),(length/4,1),(0,1)])
    shell.face(stone,[(left[0],w,cap),(left[1],w,cap),(right[1],-w,cap),(right[0],-w,cap)])
    band=bands[index%len(bands)]
    for s,spans in [(1,left),(-1,right)]:
        a,b=spans
        shell.face(stone,[(a,s*w,0),(b,s*w,0),(b,s*w,cap),(a,s*w,cap)],
                   [(0,0),((b-a)/3,0),((b-a)/3,1),(0,1)])
        # Low painted curb and a coloured dado, with the original graffiti above.
        p.box(base,(a+b)/2,s*(w-.018),.146,b-a,.055,.206)
        p.box(band,(a+b)/2,s*(w-.009),.402,b-a,.021,.325)
        p.box(enamel,(a+b)/2,s*(w-.011),.597,b-a,.024,.044)
        for t in (a+.63,b-.63):
            p.box(iron,t,s*(w-.032),1.52,.092,.055,2.95)
            for h in (.56,.88,1.20):
                p.box(gold,t,s*(w-.066),h,.10,.018,.142)
    for i,sign in enumerate([-1,1]):
        # Step out beyond the thicker refurbished skin at the west entrance.
        extra=.25 if west and not i else 0
        edge=min(left[i],axis[i],right[i]) if not i else max(left[i],axis[i],right[i])
        x=edge+sign*(.095+extra)
        p.box(stone,x,0,cap+.195,.40+extra*2,w*2+1.00,.40)
        p.box(band,x+sign*(.214+extra),0,cap+.16,.062,w*2+.92,.208)
        p.box(zinc,x,0,cap+.425,.57+extra*2,w*2+1.12,.054)
        for s,spans in [(1,left),(-1,right)]:
            y=s*(w+.207)
            depth=abs(spans[i]-edge)+extra+.36
            p.box(cream,spans[i]+sign*(depth/2-.117),y,cap/2,depth,.414,cap)
            front=x+sign*.17
            p.box(base,front,y,.66,.111,.434,1.25)
            p.box(black,front+sign*.061,y,.696,.026,.29,1.03)
            for h in [.26,.54,.82,1.10]:
                p.face(gold,[(front+sign*.078,y+sign*t,h+dz)
                    for t,dz in [(-.145,.01),(.145,-.097),(.145,.045),(-.145,.152)]])
        # Number plates centred on the lintels.
        x+=sign*(.27+extra)
        p.box(blue,x,0,cap+.187,.06,.971,.39)
        for at in [-.447,.447]:
            p.box(zinc,x+sign*.034,at,cap+.186,.015,.022,.342)
        for tri in number(d['number']):
            p.face(enamel,[(x+sign*.038,sign*t.x,cap+.184+t.y) for t in tri])
    a,b=axis
    count=max(2,round((b-a)/4))
    p.box(iron,(a+b)/2,0,cap-.016,b-a,.052,.034)
    for j in range(count):
        x=a+(j+.5)*(b-a)/count
        p.box(iron,x,0,cap-.055,.34,1.24,.088)
        p.box(glow,x,0,cap-.108,.245,1.14,.033)
    title=d['number']+' • '+str(index+1).zfill(2)
    obj=p.make('Проезд '+title,frames,origin)
    obj.rotation_euler.z=yaw
    obj['drive_house']=key
    obj['drive_width']=d['width']
    obj['drive_length']=length
    shell.make('Свод '+title,shells,origin).rotation_euler.z=yaw

for i,drive in enumerate(drives):
    print(drive['building'],drive['drive'],flush=True)
    build(drive,i)
assert all(im.packed_file for im in bpy.data.images if im.source=='FILE')
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True)
