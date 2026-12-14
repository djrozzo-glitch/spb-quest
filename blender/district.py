"""Read the Three.js snapshot in metres. Convert (x,y,z) to Blender (x,-z,y)."""
from collections import defaultdict
import gzip
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'dist/workshop'
ASSETS = ROOT / 'src/sikeyrosa/assets'
C = np.array([[1,0,0],[0,0,-1],[0,1,0]], dtype=np.float32)


def collection(name, parent=None):
    target = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(target)
    return target


def link(name, data, target, at=(0,0,0)):
    obj = bpy.data.objects.new(name, data)
    target.objects.link(obj)
    obj.location = at
    return obj


def finish(name, rgb, rough=.78, metal=0, image=None, colors=False, alpha=False, opacity=1):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, opacity)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    wire = m.node_tree.links.new
    p = nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Base Color'].default_value = (*rgb,1)
    p.inputs['Alpha'].default_value = opacity
    channel = None
    if image:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(image),check_existing=True)
        tex.location = (-940,260)
        channel = tex.outputs['Color']
        if alpha:
            wire(tex.outputs['Alpha'],p.inputs['Alpha'])
    if colors:
        tint = nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Tint'
        tint.location = (-940,-160)
        if channel is None:
            channel = tint.outputs[0]
        else:
            mix = nodes.new('ShaderNodeMixRGB')
            mix.location = (-600,260)
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            wire(channel,mix.inputs[1])
            wire(tint.outputs[0],mix.inputs[2])
            channel = mix.outputs[0]
    if channel:
        if min(rgb)<.999:
            mult = nodes.new('ShaderNodeMixRGB')
            mult.location = (-360,260)
            mult.blend_type = 'MULTIPLY'
            mult.inputs[0].default_value = 1
            mult.inputs[2].default_value = (*rgb,1)
            wire(channel,mult.inputs[1])
            channel = mult.outputs[0]
        wire(channel,p.inputs['Base Color'])
    return m


def import_district(data):
    raw = (CACHE/'geometry.bin').read_bytes()

    def read(pair, width, dtype=np.float32):
        return np.frombuffer(raw, dtype, pair[1], pair[0]).reshape(-1,width)

    materials = []
    for i, spec in enumerate(data['materials']):
        image = CACHE/spec['map'] if spec['map'] else None
        name = spec['name'] or ('Surface %03d' % i)
        materials.append(finish(name,spec['rgb'],spec['rough'],spec['metal'],image,
                                spec['colors'],spec['alpha'],spec['opacity']))

    houses = collection('10  Панельные дома и дворы')
    terrain = collection('20  Дороги, озёра и газоны')
    street = collection('30  Улица и игровые площадки')
    transport = collection('31  Машины, остановки, переходы')
    retro = collection('32  Дворовые находки и арки')
    plants = collection('40  Деревья и кусты')
    hidden = collection('60  Квест и духи • метки')
    pose = collection('01  Скейтер • игровая поза')
    source = collection('90  Образцы для Geometry Nodes')
    source.hide_render = source.hide_viewport = True
    hidden.hide_render = hidden.hide_viewport = True

    def build_mesh(name, items, target, prototype=False):
        verts, uvs, colors, faces, slots, ids = [], [], [], [], [], []
        count = 0
        for item in items:
            g = data['geometries'][item['geometry']]
            spec = data['materials'][item['material']]
            xyz = read(g['position'],3)
            uv = read(g['uv'],2) if g['uv'] else np.zeros((len(xyz),2))
            if spec['map']:
                tr = np.array(spec['matrix']).reshape(3,3).T
                uv = uv @ tr[:2,:2].T + tr[:2,2]
                if not spec['flip']:
                    uv[:,1] = 1 - uv[:,1]
            color = read(g['color'],3) if g['color'] and spec['colors'] else None
            idx = read(g['index'],3,np.uint32) if g['index'] else np.arange(len(xyz)).reshape(-1,3)
            # Strip the zero-area triangles of clipped road quads before editing.
            valid = np.all([np.any(xyz[idx[:,j]]!=xyz[idx[:,(j+1)%3]],axis=1)
                            for j in range(3)],axis=0)
            idx = idx[valid]
            if not len(idx):
                continue
            root = np.array(item['world']).reshape(4,4).T
            if prototype:
                transforms = np.eye(4)[None,:,:]
            elif item['instances']:
                transforms = root @ read(item['instances'],16).reshape(-1,4,4).transpose(0,2,1)
            else:
                transforms = root[None,:,:]
            k = len(transforms)
            co = xyz @ transforms[:,:3,:3].transpose(0,2,1) + transforms[:,None,:3,3]
            verts.append(co.reshape(-1,3) @ C.T)
            faces.append((idx[None,:,:]+np.arange(k)[:,None,None]*len(xyz)+count).reshape(-1,3))
            uvs.append(np.tile(uv,(k,1)))
            colors.append(np.tile(color,(k,1)) if color is not None else None)
            ids.append(np.full(len(idx)*k,len(slots),dtype=np.int32))
            slots.append(materials[item['material']])
            count += len(xyz)*k
        if not count:
            return
        coords = np.concatenate(verts).astype('f')
        center = (coords.max(0)+coords.min(0))/2 if not prototype else np.zeros(3)
        indices = np.concatenate(faces).astype('i').ravel()
        # Weld the triangle soup of facade panels. Preserve separate UVs and paint
        # on each loop, so editing one corner never blends two storey colours.
        loops = indices
        if items[0].get('house'):
            _, keep, remap = np.unique(coords,axis=0,return_index=True,return_inverse=True)
            coords = coords[keep]
            indices = remap.ravel()[loops].astype('i')
            assert np.all(np.diff(np.sort(indices.reshape(-1,3),axis=1),axis=1)>0), name
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(coords))
        mesh.vertices.foreach_set('co',(coords-center).astype('f').ravel())
        mesh.loops.add(len(indices))
        mesh.loops.foreach_set('vertex_index',indices)
        mesh.polygons.add(len(indices)//3)
        mesh.polygons.foreach_set('loop_start',np.arange(0,len(indices),3,dtype='i'))
        for m in slots:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index',np.concatenate(ids))
        mesh.update(calc_edges=True)
        if any(data['materials'][it['material']]['map'] for it in items):
            layer = mesh.uv_layers.new(name='UVMap',do_init=False)
            layer.data.foreach_set('uv',np.concatenate(uvs)[loops].astype('f').ravel())
        if any(col is not None for col in colors):
            tint = np.ones((count,4),dtype='f')
            tint[:,:3] = np.concatenate([col if col is not None else np.ones_like(v)
                                          for col,v in zip(colors,verts)])
            if items[0].get('house'):
                tint = tint[loops]
            domain = 'CORNER' if items[0].get('house') else 'POINT'
            layer = mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain=domain)
            layer.data.foreach_set('color',tint.ravel())
        mesh.update()
        return link(name,mesh,target,center)

    def instancer(item, name, target):
        master = build_mesh(name+' • мастер',[item],source,True)
        matrices = read(item['instances'],16).reshape(-1,4,4).transpose(0,2,1)
        bases = C @ matrices[:,:3,:3] @ C.T
        scales = np.linalg.norm(bases,axis=1)
        rotations = np.array([Matrix(m).to_euler() for m in bases],dtype='f')
        points = bpy.data.meshes.new(name)
        points.vertices.add(len(matrices))
        points.vertices.foreach_set('co',(matrices[:,:3,3] @ C.T).ravel())
        for key, values in [('size_xyz',scales),('rotation_xyz',rotations)]:
            attr = points.attributes.new(name=key,type='FLOAT_VECTOR',domain='POINT')
            attr.data.foreach_set('vector',values.ravel())
        points.update()
        field = link(name,points,target)
        tree = bpy.data.node_groups.new(name,'GeometryNodeTree')
        tree.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
        tree.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
        def node(kind,x,y):
            n = tree.nodes.new(kind)
            n.location=(x,y)
            return n
        inst = node('GeometryNodeInstanceOnPoints',0,0)
        ref = node('GeometryNodeObjectInfo',-370,-70)
        ref.inputs['Object'].default_value = master
        tree.links.new(node('NodeGroupInput',-370,100).outputs[0],inst.inputs['Points'])
        tree.links.new(ref.outputs['Geometry'],inst.inputs['Instance'])
        for i,(key,socket) in enumerate([('size_xyz','Scale'),('rotation_xyz','Rotation')]):
            attr=node('GeometryNodeInputNamedAttribute',-370,-350-i*180)
            attr.data_type='FLOAT_VECTOR'
            attr.inputs['Name'].default_value=key
            tree.links.new(attr.outputs['Attribute'],inst.inputs[socket])
        tree.links.new(inst.outputs['Instances'],node('NodeGroupOutput',320,0).inputs[0])
        field.modifiers.new('Повторения','NODES').node_group=tree

    by_house = defaultdict(list)
    for it in data['objects']:
        if it.get('house'):
            by_house[it['house']].append(it)
            continue
        spec = data['materials'][it['material']]
        name = it['name'] or spec['name'] or materials[it['material']].name
        t = street
        if it['hidden'] or name.startswith('Spirit'):
            t = hidden
        elif name in ['Stance','Deck']:
            t = pose
        elif name.startswith('Terrain'):
            t = terrain
        elif 'foliage' in name or (it['instances'] and (spec['colors'] or spec['map'] and not it['name'])):
            t = plants
        elif name.startswith(('ВАЗ','ГАЗ','Crossing','Vehicle','Pedestrian','ул.','Transit')):
            t = transport
        elif it['name']:
            t = retro
        if it['instances'] and it['instances'][1] >= 16*100:
            if it['instances'][1]//16 > 8000:
                name='Ограды • '+name
            instancer(it,name,t)
        else:
            build_mesh(name,[it],t)
    for osm,items in by_house.items():
        obj = build_mesh(items[0]['name'],items,houses)
        obj['osm_id'] = osm
    assert len(by_house)==len(houses.objects)
    print('Buildings:',len(by_house),'materials:',len(materials),flush=True)


def import_rig():
    target = collection('02  Meshy • риг, клипы и доска')
    for part in ('skater','skateboard'):
        file = CACHE/('meshy-'+part+'.glb')
        file.write_bytes(gzip.decompress((ASSETS/(file.name+'.gz')).read_bytes()))
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(file),import_pack_images=True,disable_bone_shape=True)
        for obj in set(bpy.data.objects)-old:
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            target.objects.link(obj)
    for a in bpy.data.actions:
        a.use_fake_user=True
    assert len(bpy.data.actions)>=6, 'Missing Meshy actions'
    target.hide_render = target.hide_viewport = True
    print('Actions:',[a.name for a in bpy.data.actions],flush=True)
