"""Render a branch card from individual bent leaves for the Esenina trees."""
from math import sin, cos, pi
from pathlib import Path
from random import Random
import sys
import bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).parent))
from kit import Parts, paint
from district import link

target = Path(sys.argv[-1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=6
sc.cycles.use_denoising=False
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=512
sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('Overcast')
sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.85,.94,1,1)
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value=1.6
camera=link('Top',bpy.data.cameras.new('Ortho'),sc.collection,(0,.435,3))
sc.camera=camera
camera.data.type='ORTHO'
camera.data.ortho_scale=1.26
sun=link('Softbox',bpy.data.lights.new('Sun','SUN'),sc.collection)
sun.data.energy=3
sun.rotation_euler=(.3,-.25,0)
sun.data.angle=.3
rng=Random(81)
p=Parts()
bark=paint('Twigs','59462e')
pigments=[paint('Leaf',c) for c in ('608028','92a934','89a541','9ab642','70903c','467136','bcc959')]
def twig(start,angle,length,level):
    def point(t):
        theta=angle+.13*sin(t*3)
        return start+Vector((sin(theta)*length*t,cos(theta)*length*t,.06*t*t))
    width=.0013*(level+1)
    for i in range(3):
        p.tube(bark,point(i/3),point((i+1)/3),width*(1-i*.19),5,width*(.81-i*.19))
    count=11 if level==2 else 8
    for i in range(count):
        t=.19+i*.8/(count-1)
        a=angle+(-1 if i%2 else 1)*rng.uniform(.52,1.34)*(1.08-t*.52)
        origin=point(t)
        if level:
            twig(origin,a,length*(.53-.31*t)*rng.uniform(.9,1.15),level-1)
        if level<2:
            d=Vector((sin(a),cos(a),rng.uniform(-.45,.35)))*rng.uniform(.031,.064)
            side=Vector((cos(a),-sin(a),rng.uniform(-.74,.74)))*d.length*.28
            bend=Vector((.003,.002,.007))
            mat=rng.choice(pigments)
            mid=origin+d*.44+bend
            for sign in (-1,1):
                edge=side*sign
                q=origin+edge+d*.32
                r=origin+edge*.77+d*.66
                p.face(mat,[origin,origin+edge*.64+d*.08,q,mid])
                p.face(mat,[mid,q,r,origin+d])
twig(Vector((0,-.09,0)),.01,.86,2)
p.make('Betula • branch',sc.collection)
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=str(target/'betula.png')
bpy.ops.render.render(write_still=True)
