"""One-time migration of packed courtyard paint. Save to a new scene, never edit the input."""
import bpy
import json
import sys
from pathlib import Path
from mathutils import Vector
from random import Random

sys.path.insert(0,str(Path(__file__).parent))
from district import ASSETS
from kit import Parts

# A fresh capture already has the new atlas on the neighbourhood walls.
# Only the authored Esenina piers still use the old 6 x 4 layout.
details_only='--details-only' in sys.argv[sys.argv.index('--')+1:]
dest=Path(sys.argv[-1]).resolve()
if dest.exists() or not bpy.app.background or dest.suffix!='.blend':
    raise ValueError('Specify an unused .blend output after --')
tiles=json.loads((ASSETS/'spray.json').read_text())
ink=bpy.data.materials['Rave flyer wordmarks']
old={'Courtyard mural paint','Handstyle and marker tags','Paint pen song fragments',ink.name}
image=bpy.data.images.load(str(ASSETS/'spray.webp'))
image.pack()
rng=Random(1997)
web=bpy.data.collections['WEB'].all_objects
# In the detailed court the old panel order follows the authored spray_runs.
picks={6:0,15:7,9:3,16:6,1:11,7:9,18:12,10:14,20:15}
changed=0

def fit(index,w,h):
    t=tiles[index]
    k=min(w/t['w'],h/t['h'])
    def uv(s,v):
        return ((t['x']+s*t['w'])/2048,1-(t['y']+(1-v)*t['h'])/1536)
    return t['w']*k,t['h']*k,uv

# The old district contains quads, triangle pairs and a few clipped triangles.
# Reconstruct the local U and V axes from three corners before changing a mesh.
for m in list(bpy.data.materials):
    if m.name not in old: continue
    for node in m.node_tree.nodes:
        if node.type=='TEX_IMAGE':
            if node.image.name.startswith('spray'): raise ValueError('Already converted')
            node.image=image

for mesh in bpy.data.meshes:
    slots={i for i,m in enumerate(mesh.materials) if m and m.name in old}
    if not slots: continue
    details=any(obj.data==mesh for obj in web)
    if details_only and not details: continue
    uv=mesh.uv_layers[0].data
    points={}
    stamps={}
    for face in mesh.polygons:
        if face.material_index not in slots:continue
        material=mesh.materials[face.material_index]
        corners=[uv[k].uv.copy() for k in face.loop_indices]
        a,b,d=[mesh.vertices[i].co.copy() for i in list(face.vertices)[:3]]
        cols,rows=(6,4) if material.name in {ink.name,'Paint pen song fragments'} else (3,2)
        col,row=int(corners[0].x*cols),int(corners[0].y*rows)
        coord=[Vector(((p.x*cols-col-.008)/.984,(p.y*rows-row-.008)/.984)) for p in corners]
        ab,ad=coord[1]-coord[0],coord[2]-coord[0]
        area=ab.x*ad.y-ad.x*ab.y
        if abs(area)<1e-6: raise ValueError(mesh.name)
        right=((b-a)*ad.y-(d-a)*ab.y)/area
        up=((d-a)*ab.x-(b-a)*ad.x)/area
        center=a+right*(.5-coord[0].x)+up*(.5-coord[0].y)
        key=tuple(round(q,2) for q in center)
        if key not in stamps:
            if details:
                index=picks[(rows-1-row)*cols+col]
            else:
                ratio=right.length/up.length
                index=rng.choice([i for i,t in enumerate(tiles) if .39<ratio*t['h']/t['w']<2.6] or [7,11,12])
            stamps[key]=index
        w,h,region=fit(stamps[key],right.length,up.length)
        for k,vert,(s,v) in zip(face.loop_indices,face.vertices,coord):
            q=center+right.normalized()*(s-.5)*w+up.normalized()*(v-.5)*h
            if vert in points and (points[vert]-q).length>.001:
                raise ValueError('Conflicting corner '+mesh.name)
            points[vert]=q
            uv[k].uv=region(s,v)
        changed+=1
    for f in mesh.polygons:
        if f.material_index not in slots:
            assert all(i not in points for i in f.vertices),mesh.name
    for i,point in points.items(): mesh.vertices[i].co=point
    for slot in slots: mesh.materials[slot]=ink
    mesh.update()

# Ink on the plywood follows the ramp plane. Keep off the strips and steel coping.
for obj in list(bpy.data.collections['Skate'].all_objects):
    if obj.get('ride_type')!='bank':continue
    index={564:0,578:3,868:6,1091:9}.get(round(obj.location.x))
    if index is None and not (861<=obj.location.x<=882 or 1085<=obj.location.x<=1122):continue
    if index is None:index=(6 if obj.location.x<900 else 9)+int(obj.location.x)%3
    coords=list(obj['ride_profile'])
    profile=list(zip(coords[::2],coords[1::2]))
    a,b=max(zip(profile,profile[1:]),key=lambda pair:pair[1][1]-pair[0][1])
    slope=Vector((b[0]-a[0],0,b[1]-a[1]))
    mid=Vector(((a[0]+b[0])/2,0,(a[1]+b[1])/2+.007))
    w,h,uv=fit(index,obj['ride_width']-.53,slope.length-.2)
    corners=[(0,0),(1,0),(1,1),(0,1)]
    part=Parts()
    part.face(ink,[mid+Vector((0,(.5-u)*w,0))+slope.normalized()*(v-.5)*h for u,v in corners],
              [uv(*p) for p in corners])
    part.make('Краска • '+tiles[index]['name'],obj.users_collection[0],obj.location)
print('Updated paint faces',changed,flush=True)
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
