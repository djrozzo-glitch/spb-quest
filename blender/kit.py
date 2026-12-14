"""Hand-built skate kit and street furniture in Blender units (metres, +Z up)."""
from math import cos, sin, tau, pi
from random import Random
import bpy
from mathutils import Vector
from district import finish, collection, link, CACHE

rng = Random(2007)


def paint(label, color, rough=.71, metal=0, texture=None):
    rgb = [(int(color[i:i+2],16)/255)**2.2 for i in (0,2,4)]
    return finish(label,rgb,rough,metal,CACHE/f'{texture}.jpg' if texture else None)


class Parts:
    def __init__(self):
        self.v, self.f, self.uv, self.mats, self.indices = [], [], [], [], []

    def face(self, mat, pts, uvs=None):
        self.f.append(tuple(range(len(self.v),len(self.v)+len(pts))))
        self.v.extend(pts)
        if mat not in self.mats:
            self.mats.append(mat)
        self.indices.append(self.mats.index(mat))
        self.uv.extend(uvs or [(0,0),(1,0),(1,1),(0,1)][:len(pts)])

    def box(self,m,x,y,z,w,d,h):
        v=[(x+u*w*.5,y+v*d*.5,z+t*h*.5) for t in [-1,1]
           for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            self.face(m,[v[i] for i in face])

    def tube(self,m,a,b,r,n=10,r2=None):
        a,b = Vector(a),Vector(b)
        w = (b-a).normalized()
        u = w.orthogonal().normalized()
        v = w.cross(u)
        for i in range(n):
            t,q = i*tau/n,(i+1)*tau/n
            j,k = u*cos(t)+v*sin(t),u*cos(q)+v*sin(q)
            p0,p1,p2,p3 = a+j*r,a+k*r,b+k*(r2 or r),b+j*(r2 or r)
            self.face(m,[p0,p1,p2,p3])
            self.face(m,[a,p1,p0])
            self.face(m,[b,p3,p2])

    def make(self,name,target,location=(0,0,0),solid=None):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv',[x for uv in self.uv for x in uv])
        for m in self.mats:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index',self.indices)
        mesh.update()
        obj=link(name,mesh,target,location)
        if solid:
            obj['block_size']=solid
        return obj


def create_kit(data):
    live=collection('WEB')
    props=collection('Street',live)
    sport=collection('Skate',live)
    court_names=['01  Есенина','02  Школа','03  Художников']
    parks=[collection(n,sport) for n in court_names]
    kickers=collection('04  Уличные трамплины',sport)
    ink=paint('Powder coated • ocean','203339',.54,.22)
    iron=paint('Galvanised • satin','adb5b1',.33,.46)
    chrome=paint('Coping • brushed nickel','e1e3d7',.23,.52)
    yellow=paint('Jump cue','ffce39')
    shell=paint('Cast stone','9b9990')
    cedar=paint('Varnished birch','ffffff',.54,texture=920)
    label=paint('Kontur • underprint','ffffff',texture=921)
    leaves=[paint('Grass • '+t,t) for t in ['335337','7e923f','adad63','4e6950']]
    glow=paint('Streetlight • opal','fff0c1')
    shader=glow.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Emission Color'].default_value=(1,.76,.38,1)
    shader.inputs['Emission Strength'].default_value=1.6
    accents=[paint('Enamel • '+t,t,.53,.13) for t in ['f66229','e44968','c7d947']]
    flags=[paint('Fabric • '+n,'ffffff',texture=910+i) for i,n in enumerate(court_names)]

    def bank(b,index,target,number):
        depth=b['width']*.5
        profile=b['profile']
        along=profile[-1][0]
        part=Parts()
        trim=accents[index]
        for (x,a),(u,h) in zip(profile,profile[1:]):
            part.face(cedar,[(x,-depth,a),(u,-depth,h),(u,depth,h),(x,depth,a)],
                      [(x/2.5,0),(u/2.5,0),(u/2.5,1),(x/2.5,1)])
            if h>.35:
                part.tube(chrome,(u,-depth-.04,h),(u,depth+.04,h),.024)
            for s in [-1,1]:
                y=s*depth
                part.face(ink,[(x,y,-.035),(u,y,-.035),(u,y,h),(x,y,a)])
                part.tube(trim,(x,y,a),(u,y,h),.032,8)
                for off in [0,.068]:
                    yy=y-s*(off+.053)
                    part.face(trim if not off else ink,[(x,yy,a+.004),(u,yy,h+.004),
                               (u,yy+.036,h+.004),(x,yy+.036,a+.004)])
                for step in range(1,5):
                    t=step/5
                    k=x*(1-t)+u*t
                    high=a*(1-t)+h*t
                    part.box(iron,k,y,.47*high,.035,.025,high*.95)
                    part.box(chrome,k,y-s*.132,high+.005,.022,.022,.006)
        for s in [-1,1]:
            x=along*(.53 if len(profile)>3 else .46)
            y=s*(depth+.018)
            w=min(1.34,along*.21)*s
            part.face(label,[(x+w,y,.03),(x-w,y,.03),(x-w,y,.31),(x+w,y,.31)])
            part.box(ink,along*.5,s*depth,.008,along,.048,.075)
        for x in [0,along]:
            part.box(iron,x,0,.001,.12,2*depth,.008)
        obj=part.make('Bank %02d • %s'%(number,target.name),target,(b['x'],-b['z'],.057))
        obj['ride_type']='bank'
        obj['ride_profile']=[p for pair in profile for p in pair]
        obj['ride_width']=b['width']

    def rail(r,target):
        length,z=r['length'],r['height']
        p=Parts()
        p.tube(chrome,(0,0,z-.037),(length,0,z-.037),.037,16)
        for x in [.42,length/2,length-.42]:
            p.box(ink,x,0,.071,.285,.28,.036)
            p.tube(ink,(x,0,.08),(x,0,z-.042),.044)
            p.tube(yellow,(x,0,.148),(x,0,.192),.045)
            for d in [-.09,.09]:
                p.tube(iron,(x+d,0,.09),(x+d,0,.106),.018,6)
        obj=p.make('Rail • '+target.name,target,(r['x'],-r['z'],0))
        obj['ride_type']='rail'
        obj['ride_length']=length
        obj['ride_height']=z

    def pennant(target,x,y,index,direction):
        p=Parts()
        p.box(ink,0,0,.11,.44,.44,.17)
        p.tube(iron,(0,0,.12),(0,0,4.52),.044,10,.026)
        p.tube(ink,(0,0,4.42),(0,1.05*direction,4.42),.023)
        for z in [.26,.37,1.93,2.38,4.4]:
            p.tube(accents[index],(0,0,z),(0,0,z+.065),.05)
        # Mild turn and real folds, readable when approaching the takeoff.
        def at(u,v):
            across=1-u if direction>0 else u
            return (.22*across*(1-v)+(.04+.045*(1-v))*sin(8*across+v)*(1-v),direction*(.055+.94*across),
                    2.45+1.94*v-.053*(1-v)*across)
        for i in range(12):
            for j in range(4):
                uv=[(a/12,b/4) for a,b in [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]]
                points=[at(*t) for t in uv]
                p.face(flags[index],points,uv)
                p.face(flags[index],[(x+.009,y,z) for x,y,z in reversed(points)],
                       [(1-u,v) for u,v in reversed(uv)])
        p.make('Flag • '+target.name,target,(x,y,0),[.25,.25,4.5])

    def planter(target,x,y,index):
        p=Parts()
        p.box(ink,0,0,.21,2.32,.56,.34)
        p.box(shell,0,0,.33,2.51,.64,.33)
        p.box(accents[index],0,0,.48,2.56,.68,.069)
        p.box(ink,0,0,.515,2.44,.55,.013)
        for i in range(255):
            ax,ay=rng.uniform(-1.18,1.18),rng.uniform(-.24,.24)
            t=rng.random()*tau
            w=rng.uniform(.012,.036)
            dx,dy=cos(t),sin(t)
            shade=rng.choice(leaves)
            h=rng.uniform(.67,1.02)
            mid=(h-.52)*.69+.52
            a=(ax+dx*w+dy*.068,ay+dy*w-dx*.068,mid)
            b=(ax-dx*w+dy*.068,ay-dy*w-dx*.068,mid)
            p.face(shade,[(ax+dx*w,ay+dy*w,.52),(ax-dx*w,ay-dy*w,.52),b,a])
            p.face(shade,[a,b,(ax+dy*.25,ay-dx*.25,h)])
        p.make('Grass • '+target.name,target,(x,y,0),[2.54,.68,.63])

    def bench(target,x,y,side=1,solid=False,yaw=0,source=None):
        p=Parts()
        if not solid:
            p.box(shell,0,0,0,2.10,1.03,.08)
        base=.058 if solid else .04
        for d in [-.185,-.092,0,.092,.185]:
            p.box(cedar,0,d,.49,1.76,.08,.048)
        for z in [.73,.843,.956]:
            p.box(cedar,0,.213*side,z,1.76,.04,.10)
        for u in [-.67,.67]:
            for v in [-.16,.16]:
                p.tube(ink,(u,v,base+.02),(u,v,.45),.035)
                p.box(ink,u,v,base+.0185,.147,.14,.037)
            p.box(ink,u,0,.436,.075,.49,.055)
            p.tube(ink,(u,.166*side,.36),(u,.239*side,1.0),.03)
            p.tube(ink,(u,-.19*side,.48),(u,-.19*side,.693),.02)
            p.tube(iron,(u,-.19*side,.693),(u,.19*side,.693),.02)
        seat=p.make('Bench • birch',target,(x,y,0),[1.76,.54,1] if solid else None)
        seat.rotation_euler.z=yaw
        if source:
            seat['bench_id']=source

    def lamp(target,x,y,h):
        p=Parts()
        p.tube(ink,(0,0,0),(0,0,.73),.16,12,.104)
        p.tube(iron,(0,0,.7),(0,0,h-.68),.086,12,.054)
        p.tube(ink,(0,0,.67),(0,0,.78),.115)
        for i in range(7):
            def arc(j):
                return (0,-.8+.8*cos(j*pi/14),h-.68+.8*sin(j*pi/14))
            p.tube(iron,arc(i),arc(i+1),.052)
        p.tube(iron,(0,-.8,h+.12),(0,-1.94,h+.12),.046)
        p.box(ink,0,-1.94,h+.06,.42,.76,.13)
        p.box(glow,0,-1.94,h-.028,.34,.68,.066)
        p.make('Lamp • arched',target,(x,y,0))

    # Fit the roof equipment to the actual roof triangles, including L-shaped blocks.
    skyline=collection('Roofs',props)
    for house in bpy.data.collections['10  Панельные дома и дворы'].objects:
        if house.dimensions.z<16:
            continue
        slots={i for i,m in enumerate(house.data.materials) if m.name=='Roof'}
        top=house.dimensions.z/2
        roofs=[]
        for f in house.data.polygons:
            if f.material_index in slots and f.center.z>top-.36 and f.area>10 and len(f.vertices)==3:
                roofs.append((f.area,house.location+f.center))
        if not roofs:
            continue
        roofs.sort(reverse=True,key=lambda pair:pair[0])
        base=roofs[0][1]
        vents=Parts()
        sites=[]
        for area,c in roofs:
            v=c-base
            if len(sites)>=5 or any((v-q).length<7 for q in sites):
                continue
            sites.append(v)
            x,y,z=v
            w=1.86 if area>40 else 1.03
            vents.box(shell,x,y,z+.665,w,.94,1.33)
            vents.box(ink,x,y,z+1.36,w+.14,1.06,.095)
            for h in [.69,.82,.95,1.08]:
                for sign in [-1,1]:
                    vents.box(ink,x,y+sign*.477,z+h,w*.74,.035,.069)
            if len(sites)==1:
                high=3.6+rng.random()*2.49
                vents.tube(iron,(x,y,z+1.4),(x,y,z+high),.043,7)
                for k in range(3):
                    half=.86-.14*k
                    vents.box(ink,x,y,z+high-.28*k,half*2,.044,.049)
                for sign in [-1,1]:
                    vents.tube(iron,(x+sign*.66,y,z+1.43),(x,y,z+2.64),.018,5)
        vents.make('Roof • '+house['osm_id'],skyline,base)

    for f in data['furniture']:
        if f['height']:
            lamp(props,f['x'],-f['z'],f['height'])
        else:
            bench(props,f['x'],-f['z'],yaw=f['yaw'],source=f['id'])
    for i,spot in enumerate(data['skateSpots']):
        target=parks[i]
        l,n,r,s=spot['area']
        floor=Parts()
        floor.face(paint('Concrete • '+target.name,'ffffff',.83,texture=900+i),
                   [(l,-s,0),(r,-s,0),(r,-n,0),(l,-n,0)])
        if i==0:
            rail0=spot['rails'][0]
            floor.box(yellow,rail0['x']-6.8,-rail0['z'],.006,.17,1.45,.006)
        if i==1:
            for j in range(11):
                for out in [-.8,.8]:
                    floor.box(yellow,863+j*2.8,59.5+out,.006,.94,.06,.006)
        floor.make('Plaza • '+target.name,target,(0,0,.058))
        for j,b in enumerate(spot['banks']):
            bank(b,i,target,j+1)
        for rdata in spot['rails']:
            rail(rdata,target)
        for side,z in [(1,n+.38),(-1,s-.38)]:
            free=[u for k,u,v in data['placements'] if i==k and abs(v-z)<.001]
            for j,t in enumerate([.17,.30,.43,.62,.75,.9] if i!=1 else [.16,.34,.53,.78]):
                if not free:
                    break
                x=min(free,key=lambda a:abs(a-(l+t*(r-l))))
                if abs(x-l-t*(r-l))>1.3:
                    continue
                free=[u for u in free if abs(u-x)>2.9]
                if j%3==0:
                    planter(target,x,-z,i)
                elif j%3==1:
                    pennant(target,x,-z,i,-side)
                else:
                    bench(target,x,-z,side,True)
    for i,b in enumerate(data['streetBanks']):
        bank(b,i%3,kickers,i+1)
    return live
