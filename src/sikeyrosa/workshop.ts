/// <reference types="vite/client" />
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import kit from './assets/district.glb.gz?url&inline'
import reflections from './assets/esenina-light.jpg?inline'
import { compressedGLB } from './skate-meshy'
import type { buildWorld } from './world'
import type { skateView } from './skate-view'

export function lighting(root: T.Object3D) {
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const m = o.material
    if (m instanceof T.ShaderMaterial || m.transparent || Array.isArray(m)) return
    const ground = m.name.startsWith('Terrain ') || m.name.startsWith('Concrete •')
    const fence = o instanceof T.InstancedMesh && o.count > 5000
    o.castShadow = !ground && !fence && (m.isMeshStandardMaterial || m.alphaTest > 0)
    o.receiveShadow = !!m.isMeshStandardMaterial
    if (m.name.startsWith('Concrete •') && m.map) m.map.anisotropy = 8
  })
}

// Batch by material within a block, keeping the rest of the district frustum-cullable.
function batch(source: T.Object3D[]) {
  const root = new T.Group()
  const bins = new Map<T.Material, Map<string,T.BufferGeometry[]>>()
  for (const item of source) item.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld)
    geometry.computeBoundingBox()
    const {x,z} = geometry.boundingBox!.getCenter(new T.Vector3())
    const key = Math.floor(x/80) + ',' + Math.floor(z/80) + '/' + Object.keys(geometry.attributes).sort().join('/')
    let blocks = bins.get(o.material)
    if (!blocks) bins.set(o.material, blocks = new Map())
    if (!blocks.has(key)) blocks.set(key, [])
    blocks.get(key)!.push(geometry)
  })
  for (const [mat,blocks] of bins) for (const pieces of blocks.values()) {
    const merged = pieces.length > 1 ? mergeGeometries(pieces) : pieces[0]
    if (merged) root.add(new T.Mesh(merged,mat))
    else for (const piece of pieces) root.add(new T.Mesh(piece,mat))
  }
  lighting(root)
  return root
}

export async function installArt(world: ReturnType<typeof buildWorld>, view: ReturnType<typeof skateView>) {
  const [{scene},probe] = await Promise.all([
    compressedGLB(kit), new T.TextureLoader().loadAsync(reflections).catch(() => null)
  ])
  if (probe) {
    probe.mapping = T.EquirectangularReflectionMapping
    probe.colorSpace = T.SRGBColorSpace
  }
  const cars = new Set<number>()
  const reflective = new Set<T.MeshStandardMaterial>()
  scene.traverse(o => {
    if (o.userData.parking_id != null) cars.add(o.userData.parking_id)
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const m = o.material
    if (m.name === world.paint.name) {
      // glTF V points down. The district atlas uses Three's bottom-left UVs.
      const uv = o.geometry.getAttribute('uv')
      for (let i=0; i<uv.count; i++) uv.setY(i,1-uv.getY(i))
      o.material = world.paint
      return
    }
    if (m.name.startsWith('Крона')) {
      // Depth-writing, two-sided cutouts also cast leaf-shaped shadows.
      m.transparent = false
      m.alphaTest = .38
      m.depthWrite = true
      m.side = T.DoubleSide
    }
    if (probe && m.metalness >= .35) {
      m.envMap = probe
      m.envMapRotation.y = -Math.PI / 2
      reflective.add(m)
    }
    if (m.normalMap) {
      m.normalMap.anisotropy = 4
      if (m.map) m.map.anisotropy = 8
    }
  })
  scene.updateMatrixWorld(true)
  const skate = scene.children.filter(o => o.userData.skate_only)
  const district = scene.children.filter(o => !o.userData.skate_only)
  if (!skate.length || !district.length) throw Error('Incomplete Blender scene')
  const park = batch(skate)
  const street = batch(district)
  for (const o of scene.children) {
    const size = o.userData.block_size
    if (!size) continue
    const collision = o.userData.skate_only ? world.sportCollision : world.collision
    const {x,z} = o.position
    collision.box(x,z,size[0]*Math.abs(o.scale.x),size[1]*Math.abs(o.scale.z),
      size[2]*Math.abs(o.scale.y),new T.Euler().setFromQuaternion(o.quaternion,'YXZ').y)
  }
  street.name = 'Blender • street'
  park.name = 'Blender • skate'
  world.scene.add(street)
  view.root.add(park)
  for (const item of world.scene.children) {
    if (cars.has(item.userData.parkingId)) item.visible = false
  }
  world.sky.setReflectors(reflective)
  world.originals.visible = view.park.visible = false
}

// A single fence mesh used to submit 8,586 iron panels even when looking away.
// Partition once on load. The shadow frustum can then reject distant tiles too.
export function cityBlocks(scene: T.Scene) {
  const tiles: {o:T.Object3D; x:number; z:number; range2:number}[] = []
  const cell = (x:number,z:number,size:number) => Math.floor(x/size)*1000+Math.floor(z/size)
  function track(o:T.Object3D, x:number, z:number, range:number) {
    tiles.push({o,x,z,range2:range*range})
  }
  for (const o of [...scene.children]) {
    if (o.name==='Transit stops' || o.name==='Traffic signals' || o.name==='Severny Kontur · artefacts') {
      for (const group of o.children) track(group,group.position.x,group.position.z,155)
    } else if (o instanceof T.InstancedMesh && o.count>250) {
      const groups = new Map<number,number[]>()
      const matrix = new T.Matrix4()
      const fine = o.count>5000
      for (let i=0;i<o.count;i++) {
        const a=o.instanceMatrix.array
        const key=cell(a[i*16+12],a[i*16+14],fine?50:165)
        if (!groups.has(key)) groups.set(key,[])
        groups.get(key)!.push(i)
      }
      for (const indices of groups.values()) {
        const rack=new T.InstancedMesh(o.geometry,o.material,indices.length)
        indices.forEach((value,i)=>{ o.getMatrixAt(value,matrix); rack.setMatrixAt(i,matrix) })
        rack.computeBoundingSphere()
        const {center,radius}=rack.boundingSphere!
        track(rack,center.x,center.z,radius+(fine?125:385))
        scene.add(rack)
      }
      scene.remove(o)
      o.dispose()
    } else if (o instanceof T.Mesh && !o.geometry.index && o.geometry.attributes.position.count>24000) {
      // Split non-indexed facade strips by triangle without changing UVs or tints.
      const geo=o.geometry as T.BufferGeometry
      const pos=geo.getAttribute('position')
      const bins=new Map<number,number[]>()
      for (let i=0;i<pos.count;i+=3) {
        const id=cell(pos.getX(i),pos.getZ(i),165)
        if (!bins.has(id)) bins.set(id,[])
        bins.get(id)!.push(i,i+1,i+2)
      }
      for (const ids of bins.values()) {
        const part=new T.BufferGeometry()
        for (const [name,attr] of Object.entries(geo.attributes)) part.setAttribute(name,attr)
        part.setIndex(ids)
        const bounds=new T.Box3()
        const point=new T.Vector3()
        for (const i of ids) bounds.expandByPoint(point.fromBufferAttribute(pos,i))
        part.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
        const {center,radius}=part.boundingSphere
        const mesh=new T.Mesh(part,o.material)
        track(mesh,center.x,center.z,525+radius)
        scene.add(mesh)
      }
      scene.remove(o)
    }
  }
  return (x:number,z:number) => {
    for (const tile of tiles) tile.o.visible=(x-tile.x)**2+(z-tile.z)**2<=tile.range2
  }
}
