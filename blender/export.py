"""Export only the authored layer, preserving lightweight instancing in the browser."""
import bpy
import gzip
import json
import struct
from pathlib import Path
from tempfile import TemporaryDirectory

ASSETS=Path(__file__).resolve().parents[1]/'src/sikeyrosa/assets'
if not bpy.app.background:
    raise RuntimeError('Run the exporter with blender -b on a saved file. It toggles the render-only bevels.')
# The renderer shares its inline WebP with the district. Export the UVs and
# material slot, leaving the full-resolution image packed only in the .blend.
ink=bpy.data.materials['Rave flyer wordmarks']
for node in list(ink.node_tree.nodes):
    if node.type=='TEX_IMAGE': ink.node_tree.nodes.remove(node)
web=bpy.data.collections['WEB']
sport=bpy.data.collections['Skate']
layout={'houses':[],'banks':[],'rails':[]}
assert all(im.packed_file for im in bpy.data.images if im.source=='FILE'), 'Pack external images first'
for obj in web.all_objects:
    if obj.get('parking_id'):
        # The small Cycles bevel on each rim and screw accounts for over
        # 200,000 triangles on the lot. Keep the welded base for WebGL.
        for modifier in obj.modifiers:
            if modifier.name.startswith('Радиусы •'):
                modifier.show_viewport=modifier.show_render=False
    obj['skate_only']=obj.name in sport.all_objects
    if obj.get('osm_id'):
        layout['houses'].append(obj['osm_id'])
    if obj.get('ride_type'):
        pos,rot,scale=obj.matrix_world.decompose()
        if rot.angle>.001 or any(abs(v-1)>.0001 for v in scale):
            raise ValueError(f'{obj.name}: grind and bank physics require axis alignment and unit scale')
        if obj['ride_type']=='bank':
            if abs(pos.z-.057)>.001:
                raise ValueError(f'{obj.name}: unexpected ground height')
            profile=list(obj['ride_profile'])
            layout['banks'].append(dict(x=round(pos.x,4),z=round(-pos.y,4),width=obj['ride_width'],
                 profile=[profile[i:i+2] for i in range(0,len(profile),2)]))
        else:
            if abs(pos.z)>.001:
                raise ValueError(f'{obj.name}: unexpected ground height')
            layout['rails'].append(dict(x=round(pos.x,4),z=round(-pos.y,4),
                                      length=obj['ride_length'],height=obj['ride_height']))
for key in ['banks','rails']:
    layout[key].sort(key=lambda obj: obj['x'])
assert len(layout['rails'])==3 and len(layout['banks'])>5, 'Check WEB/Skate collection'
with TemporaryDirectory() as tmp:
    path=Path(tmp)/'district.glb'
    result=bpy.ops.export_scene.gltf(
        filepath=str(path),export_format='GLB',collection='WEB',export_animations=False,
        export_cameras=False,export_lights=False,export_extras=True,export_apply=True,
        export_yup=True,export_image_format='AUTO',export_jpeg_quality=83,
        export_vertex_color='ACTIVE')
    assert 'FINISHED' in result
    raw=path.read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    meta=json.loads(raw[20:20+size])
    slot=next(i for i,m in enumerate(meta['materials']) if m['name']==ink.name)
    panels=[p for m in meta['meshes'] for p in m['primitives'] if p.get('material')==slot]
    assert panels and all('TEXCOORD_0' in p['attributes'] for p in panels)
    assert len(meta['meshes'])>=len(layout['banks'])
    assert all('bufferView' in img for img in meta['images'])
    assert all('skate_only' in node.get('extras',{}) for node in meta['nodes'] if 'mesh' in node)
    print('Packed GLB:',len(meta['meshes']),'meshes,',len(meta['images']),'images')
    (ASSETS/'district.glb.gz').write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    (ASSETS/'district-layout.json').write_text(json.dumps(layout,indent=2)+'\n')
