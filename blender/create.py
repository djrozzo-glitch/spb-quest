"""Create a new, self-contained district scene. Never overwrite an artist's working file."""
import sys
import json
from pathlib import Path
import bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).parent))
from district import CACHE, ROOT, collection, link, import_district, import_rig
from kit import create_kit
from frontage import frontages

destination = Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else ROOT/'dist/Ozerki.blend'
if destination.exists():
    raise FileExistsError(destination)
bpy.ops.wm.read_factory_settings(use_empty=True)
data=json.loads((CACHE/'scene.json').read_text())
scene=bpy.context.scene
scene.name='ОЗЕРКИ • 2007'
scene.unit_settings.system='METRIC'
scene.render.fps=30
scene.frame_end=120
scene.render.resolution_x=1600
scene.render.resolution_y=900
scene.render.resolution_percentage=100
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.cycles.transparent_max_bounces=12
scene.view_settings.view_transform='AgX'
scene.world=bpy.data.worlds.new('Северное лето')
scene.world.use_nodes=True
nodes=scene.world.node_tree.nodes
bg=nodes.get('Background')
bg.inputs[0].default_value=(.51,.7,1,1)
bg.inputs[1].default_value=.68
# A softly graded sky and a separate, warmer sun.
sky=nodes.new('ShaderNodeTexSky')
sky.location=(-580,340)
sky.sky_type='HOSEK_WILKIE'
sky.sun_direction=Vector((-.48,-.76,.88)).normalized()
sky.turbidity=3.7
mix=nodes.new('ShaderNodeMixRGB')
mix.location=(-300,300)
mix.inputs[0].default_value=.36
mix.inputs[1].default_value=(.51,.7,1,1)
scene.world.node_tree.links.new(sky.outputs[0],mix.inputs[2])
scene.world.node_tree.links.new(mix.outputs[0],bg.inputs[0])
rig=collection('00  Камеры и освещение')
sun=bpy.data.lights.new('16h • солнце','SUN')
sun.energy=3.25
sun.angle=.043
sun.color=(1,.805,.57)
light=link('Солнце',sun,rig,(548,120,62))
light.rotation_euler=Vector((.48,.76,-.88)).to_track_quat('-Z','Y').to_euler()


def camera(name, eye, aim, lens):
    camera=bpy.data.cameras.new(name)
    camera.lens=lens
    camera.clip_end=3500
    camera.clip_start=.06
    obj=link(name,camera,rig,eye)
    obj.rotation_euler=(Vector(aim)-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj


scene.camera=camera('Старт • Есенина',(548.16,92.88,1.52),(554,94.2,1.14),28)
camera('Спот • Есенина',(541,79,14),(565,92,0),30)
camera('Спот • Школа',(853,69,12),(872,56,0),36)
camera('Спот • Художников',(1074,91,9),(1103,102,0),31)
camera('Видеопрокат',(595,77,2.25),(604,83,1.8),32)
camera('Метро',(-17,288,6),(0,322,3),33)
camera('Озеро',(-305,321,3),(-339,368,1.2),35)
top=camera('План района',(378,107,1300),(378,107,0),35)
top.data.type='ORTHO'
top.data.ortho_scale=2150
scene.cursor.location=(552,94,.057)
import_rig()
import_district(data)
create_kit(data)
frontages()
markers=collection('61  Задания • координаты')
markers.hide_render=markers.hide_viewport=True
for record in data['stages']+data['finds']:
    x,z=record['at']
    obj=link(record.get('label',record['title']),None,markers,(x,-z,1))
    obj.empty_display_type='SPHERE'
    obj.empty_display_size=.6

readme=bpy.data.texts.new('README • ОЗЕРКИ')
readme.write("""ОЗЕРКИ   /   ЛЕТО 2007
1 ед. = 1 метр. В игре Three.js точка Blender (x, y, z) становится (x, z, −y).
Камеры 00 — старт, три спота, озеро, метро и общий план.
01 — опорная поза на доске. Исходный риг, шесть Actions и доска находятся в скрытой коллекции 02.
10 — цельные объекты по адресам. Найти дом можно по его osm_id.
90 — исходные образцы Geometry Nodes для оград, листвы и повторяющихся деталей.
WEB / Skate и WEB / Street — игровые объекты. Для замены отдельного дома переместите его в Street и сохраните osm_id.
Не сдвигайте фундамент без правки коллизий. Базовые контуры и игровые правила живут в TypeScript.
Сохраните копию и запустите blender/export.py из репозитория. Подробности в blender/README.md.
Геоданные © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
""")
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.clip_end=3600
        space.clip_start=.04
        space.overlay.show_overlays=False
        space.shading.type='MATERIAL'
        space.shading.color_type='TEXTURE'
        space.shading.light='STUDIO'
        space.shading.show_cavity=True
        space.shading.cavity_type='WORLD'
        space.region_3d.view_distance=9
        space.region_3d.view_location=(554,94,1)
        space.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
        space.region_3d.view_perspective='CAMERA'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=None
bpy.ops.file.pack_all()
for img in bpy.data.images:
    if img.packed_file:
        img.filepath_raw='//textures/'+Path(img.filepath).name
        for packed in img.packed_files:
            packed.filepath=img.filepath_raw
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True)
