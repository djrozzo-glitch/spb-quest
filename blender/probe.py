"""Bake the actual local surroundings for the glass and clear coat in Three.js."""
import bpy
from pathlib import Path
sc=bpy.context.scene
sc.view_settings.exposure=.32
sc.camera=bpy.data.objects['Двор • отражения']
sc.render.resolution_x=1536
sc.render.resolution_y=768
sc.render.resolution_percentage=100
sc.cycles.samples=6
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=91
assets=Path(__file__).resolve().parents[1]/'src/sikeyrosa/assets'
sc.render.filepath=str(assets/'esenina-light.jpg')
bpy.data.collections['01  Скейтер • игровая поза'].hide_render=True
bpy.ops.render.render(write_still=True)
for c in sc.collection.children:
    if c.name!='00  Камеры и освещение':
        c.hide_render=True
sc.render.resolution_x=2048
sc.render.resolution_y=1024
sc.cycles.samples=2
sc.cycles.use_denoising=False
sc.render.filepath=str(assets/'esenina-sky.jpg')
bpy.ops.render.render(write_still=True)
