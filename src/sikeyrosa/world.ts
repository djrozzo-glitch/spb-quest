import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, randomSeed } from '../facade'
import { buildingSeed, facadeLayout, facadeMaterials, upperWindow } from './facade-materials'
import { barriers, createStreetCollision } from './street-collision'
import { addCourtyards, playgroundMaterials } from './courtyard-playgrounds'
import { addTransit } from './transit'
import { drawFences } from './wrought-fences'
import { loggiaFacades } from './loggia-facades'
import { asphaltStrips, benchPlacement, crossings, crossingWalkway, isMainRoad, outsideRoads, sidewalkLines,
  stripeCorners, walkWidth, zebraClearance, zebraMarkings, zebraWidth } from './street-layout'
import { districtSky, type SkateSky } from './sky'
import { atFraction, clipPassageFace, cornerWalkways, crossingIntervals, insidePassage, partitionWall, throughPoint, wallOpenings } from './building-passages'
import { addPassages } from './passages'
import { wallArt } from './wall-art'
import { addYardProps } from './yard-props'
import { addVehicles } from './vehicles-view'
import { buildSpirits } from './spirits'
import { plantingMaterials, terrainMaterials } from './landscape'
import { buildingPassages, district, extent, inArea, isBlocked, stages, type Area, type Point } from './district'

type Vertex = readonly [number, number, number]
type Batch = { vertices: number[]; uv: number[]; colors: number[] }
const boxGeometry = new T.BoxGeometry(1, 1, 1)
const trunkGeometry = new T.CylinderGeometry(.28, .51, 1, 8)
const crownGeometry = new T.PlaneGeometry(1, 1)
const shadeGeometry = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

const tuft = new T.BufferGeometry()
tuft.setAttribute('position', new T.Float32BufferAttribute([
  -.13, 0, 0, -.10, 0, 0, -.21, .23, .008,
  -.035, 0, -.037, .008, 0, -.053, .027, .29, -.17,
  .045, 0, .088, .075, 0, .101, .16, .18, .164,
  .103, 0, -.085, .121, 0, -.105, .21, .20, -.135,
], 3))
const bladeBase = new T.Color('#46572e')
const bladeTips = ['#6f803c', '#829149', '#728a51', '#969759'].map(color => new T.Color(color))
tuft.setAttribute('color', new T.Float32BufferAttribute(
  bladeTips.flatMap(tip => [bladeBase.r, bladeBase.g, bladeBase.b, bladeBase.r, bladeBase.g, bladeBase.b, tip.r, tip.g, tip.b]), 3))
tuft.computeVertexNormals()

const standard = (color: string, map?: T.Texture) =>
  new T.MeshStandardMaterial({ color, map: map ?? null, roughness: .93, side: T.DoubleSide })
const matte = (color: string) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })

function polygon(rings: Point[][]) {
  const shape = new T.Shape()
  for (const [index, ring] of rings.entries()) {
    const path = index === 0 ? shape : new T.Path()
    for (const [point, [x, z]] of ring.entries()) {
      if (point === 0) path.moveTo(x, -z)
      else path.lineTo(x, -z)
    }
    path.closePath()
    if (index) shape.holes.push(path)
  }
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

export function buildWorld(splitBuildings = false, replacements: readonly string[] = []) {
  const scene = new T.Scene()
  const collision = createStreetCollision()
  const originals = new T.Group()
  const sportCollision = createStreetCollision(false)
  scene.add(originals)
  const furniture: { x:number; z:number; height:number; yaw?:number; id?:string }[] = []
  const sky = districtSky(scene)
  sky.set('evening')
  let bright = false

  const terrain = terrainMaterials()
  const planting = plantingMaterials()
  const courtyard = playgroundMaterials()
  terrain.metres.set(courtyard.sand, 2.7)
  courtyard.rubber.forEach(material => terrain.metres.set(material, 1.8))
  for (const [key, surface] of Object.entries(terrain)) {
    if (surface instanceof T.Material) surface.name = 'Terrain ' + key
  }
  const asphalt = terrain.road
  const walk = terrain.path
  const serviceRoad = terrain.sideRoad
  const medianPaint = standard('#d9ccab')
  const zebraPaint = new T.MeshBasicMaterial({
    color: '#eee9d9', side: T.DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  })
  const rail = standard('#625e60')
  const iron = standard('#535a65')
  const underpassWalls = standard('#777a70', terrain.road.map ?? undefined)
  const underpassCeiling = standard('#64645d', terrain.road.map ?? undefined)
  underpassCeiling.emissive.set('#89816e')
  underpassCeiling.emissiveIntensity=.20
  const concrete = standard('#a49da0')
  const wood = standard('#7b5646')
  const shelterGlass = standard('#748d9f')
  const sill = standard('#abaaa1')
  const stringcourse = standard('#aaa8a0')
  const reveal = standard('#8f8b82')
  const paper = matte('#e5c99a')
  const stripe = matte('#fff1c2')
  const green = standard('#566b5c')
  const roof = standard('#66686f')
  roof.name = 'Roof'
  const kioskMetal = standard('#c1c1b7')
  const shopGlass = standard('#43535a')
  const canopyMetal = standard('#686e60')
  const warmPaper = matte('#e4d6aa')
  const markers: T.Group[] = []
  const signs: T.Sprite[] = []
  const batches = new Map<T.Material, Batch>()
  const patches = new Map<T.Material, T.BufferGeometry[]>()
  const props = new Map<T.Material, Map<T.BufferGeometry, T.Matrix4[]>>()
  const quaternion = new T.Quaternion(), tilt = new T.Quaternion()
  const axis = new T.Vector3(0, 1, 0), roll = new T.Vector3(0, 0, 1)

  // Keep the game batched. Only the Blender capture needs one group per address.
  function flush(parent: T.Object3D) {
    for (const [material, batch] of batches) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(batch.vertices, 3))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2))
      if (batch.colors.length) geometry.setAttribute('color', new T.Float32BufferAttribute(batch.colors, 3))
      geometry.computeVertexNormals()
      parent.add(new T.Mesh(geometry, material))
    }
    for (const [material, meshes] of patches) {
      const geometry = mergeGeometries(meshes)
      for (const mesh of meshes) mesh.dispose()
      if (geometry) parent.add(new T.Mesh(geometry, material))
    }
    for (const [material, kinds] of props) {
      for (const [geometry, matrices] of kinds) {
        const rack = new T.InstancedMesh(geometry, material, matrices.length)
        matrices.forEach((matrix, index) => rack.setMatrixAt(index, matrix))
        rack.computeBoundingSphere()
        parent.add(rack)
      }
    }
    batches.clear()
    patches.clear()
    props.clear()
  }

  function quad(material: T.Material, vertices: readonly [Vertex, Vertex, Vertex, Vertex], u = 1, v = 1,
    u0 = 0, v0 = 0, color?: T.Color) {
    let batch = batches.get(material)
    if (!batch) batches.set(material, batch = { vertices: [], uv: [], colors: [] })
    const tex = [[u0, v0], [u0 + u, v0], [u0 + u, v0 + v], [u0, v0 + v]]
    const tile = terrain.metres.get(material)
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const vertex = vertices[index]
      batch.vertices.push(...vertex)
      if (tile) batch.uv.push(vertex[0] / tile, -vertex[2] / tile)
      else batch.uv.push(...tex[index])
      if (color) batch.colors.push(color.r, color.g, color.b)
    }
  }

  function patch(material: T.Material, rings: Point[][], y: number) {
    let batch = patches.get(material)
    if (!batch) patches.set(material, batch = [])
    const geom = polygon(rings).translate(0, y, 0)
    const tile = terrain.metres.get(material)
    if (tile) {
      const positions = geom.getAttribute('position')
      const uv = geom.getAttribute('uv')
      for (let i = 0; i < positions.count; i++) uv.setXY(i, positions.getX(i) / tile, -positions.getZ(i) / tile)
    }
    batch.push(geom)
  }

  function instance(material: T.Material, geometry: T.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, lean = 0) {
    let kinds = props.get(material)
    if (!kinds) props.set(material, kinds = new Map())
    let matrices = kinds.get(geometry)
    if (!matrices) kinds.set(geometry, matrices = [])
    quaternion.setFromAxisAngle(axis, yaw)
    if (lean) quaternion.multiply(tilt.setFromAxisAngle(roll, lean))
    matrices.push(new T.Matrix4().compose(new T.Vector3(x, y, z), quaternion, new T.Vector3(sx, sy, sz)))
  }

  const box = (mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, lean = 0) =>
    instance(mat, boxGeometry, x, y, z, w, h, d, yaw, lean)

  function strip(points: readonly Point[], material: T.Material, width: number, y: number, trim?: 'all' | 'main', offset = 0) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [tx, tz] = points[i]
      const dx = tx - x, dz = tz - z, length = Math.hypot(dx, dz)
      if (length < .04) continue
      const ox = -dz / length, oz = dx / length
      const half = width / 2
      const left = offset + half, right = offset - half
      const footprint: Point[] = [[x + ox * left,z + oz * left], [tx + ox * left,tz + oz * left],
        [tx + ox * right,tz + oz * right], [x + ox * right,z + oz * right]]
      if (!trim) {
        const [a,b,c,d] = footprint.map(([px,pz]): Vertex => [px,y,pz])
        quad(material, [a,b,c,d])
        continue
      }
      for (const outside of outsideRoads(footprint, trim === 'main')) {
        const [first, ...edge] = outside.map(([px,pz]): Vertex => [px,y,pz])
        for (let j = 1; j < edge.length; j++) quad(material, [first,edge[j-1],edge[j],edge[j]])
      }
    }
  }

  drawFences(instance, concrete, green)

  const trees: Point[] = []
  function tree(x: number, z: number, size: number, seed: number, shrub = false) {
    const random = randomSeed(seed)
    const variety = shrub ? 3 : Math.floor(random() * 3)
    const wide = size * [.70, .96, .53, 1.25][variety]
    const high = size * [.77, .73, .91, .96][variety]
    const mid = size - high * .49
    const spin = random() * Math.PI
    const driftX = (random() - .5) * size * .11
    const driftZ = (random() - .5) * size * .11
    if (!shrub) {
      const trunk = size * .47
      const girth = size * [.036, .053, .042][variety]
      const bark = planting.bark[variety]
      collision.circle(x, z, girth * .50, trunk)
      instance(bark, trunkGeometry, x, trunk * .5, z, girth, trunk, girth, spin, .017)
      for (const sign of [-1, 1]) {
        const spread = sign * size * .074
        instance(bark, trunkGeometry, x + Math.cos(spin) * spread, size * .39,
          z - Math.sin(spin) * spread, girth * .44, size * .24, girth * .44, spin, -.62 * sign)
      }
    }
    for (let n = 0; n < (shrub ? 3 : 4); n++) {
      const width = wide * (.89 + random() * .18)
      instance(planting.leaves[variety], crownGeometry, x + driftX, mid + (random() - .5) * size * .04,
        z + driftZ, width, high * (.94 + random() * .11), 1, spin + n * Math.PI / (shrub ? 3 : 4))
    }
    instance(planting.shadow, shadeGeometry, x + size * .16, .014, z + size * .10, wide * 1.28, 1, wide * 1.05, -.67)
    trees.push([x, z])
  }

  const [x0, z0, x1, z1] = district.bounds
  patch(terrain.earth, [[[x0 - 120, z0 - 120], [x1 + 120, z0 - 120], [x1 + 120, z1 + 120],
    [x0 - 120, z1 + 120], [x0 - 120, z0 - 120]]], -.02)
  const lawnKinds = new Set(['grass', 'park', 'wood'])
  const routeRoad = district.lines.filter(line => line.name === 'улица Сикейроса')
  const tunnels = [...buildingPassages.values()].flat()
  const groundPassageRoutes = [...cornerWalkways,...tunnels
    .filter(passage=>!passage.drive && !cornerWalkways.some(route=>route.includes(passage.from)))
    .map(passage=>passage.access??[passage.from,passage.to])]
  const drives = tunnels.filter(p=>p.drive)
  const clearways = [...groundPassageRoutes.map(points=>({points,kind:'footway',width:undefined})),
    ...drives.map(p=>({points:[p.from,p.to],kind:'road',width:p.width})),
    ...crossings, ...district.lines.filter(line => line.kind === 'road' ||
    line.kind === 'footway' || line.kind === 'path' || line.kind === 'track' || line.kind === 'tram')]

  function beside(x: number, z: number, points: readonly Point[], radius: number) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i]
      if (x < Math.min(ax, bx) - radius || x > Math.max(ax, bx) + radius ||
          z < Math.min(az, bz) - radius || z > Math.max(az, bz) + radius) continue
      const dx = bx - ax, dz = bz - az
      const length = dx * dx + dz * dz
      const t = length ? T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / length, 0, 1) : 0
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < radius ** 2) return true
    }
    return false
  }

  const water = new T.ShaderMaterial({
    side: T.DoubleSide, fog: true,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { waterTime: { value: 0 } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 lakePosition;
      void main() {
        lakePosition=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float waterTime;
      varying vec3 lakePosition;
      void main() {
        vec2 p=lakePosition.xz;
        float large=sin(p.x*.42+p.y*.68-waterTime*.73)*sin(p.y*1.32-p.x*.18+waterTime*.36);
        float fine=sin(p.x*1.98+p.y*3.9+waterTime*1.12)*sin(p.y*3.8-p.x*.16);
        float gloss=1.-clamp(normalize(cameraPosition-lakePosition).y*3.,0.,1.);
        float wave=.54+.14*large+.045*fine/(1.+length(fwidth(p)));
        vec3 deep=vec3(.022,.068,.092);
        vec3 sky=vec3(.13,.21,.25);
        gl_FragColor=vec4(mix(deep,sky,gloss*wave),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const surfaces: Record<string, [T.Material, number]> = {
    grass: [terrain.grass, .001],
    park: [terrain.park, .002],
    wood: [terrain.forestFloor, .003],
    parking: [serviceRoad, .018],
    water: [water, .005],
    playground: [terrain.park, .006],
    fitness_station: [terrain.park, .007],
    pitch: [standard('#617c66'), .024],
    track: [standard('#8e6d65'), .012],
    plaza: [terrain.paving, .025],
  }

  function areaDetails(area: Area, index: number) {
    const [material, y] = surfaces[area.kind]
    patch(material, area.rings, y + (index % 17) * .000028)
    const [left, top, right, bottom] = extent(area.rings[0])
    const cx = (left + right) / 2, cz = (top + bottom) / 2
    const random = randomSeed(index + 8913)
    if (lawnKinds.has(area.kind)) {
      const span = right - left, depth = bottom - top
      const wooded = area.kind === 'wood'
      const alongRoute = routeRoad.some(line => beside(cx, cz, line.points, 90 + Math.hypot(span, depth) * .5))
      const treeCount = Math.min(wooded ? 46 : 11, Math.floor(span * depth / (wooded ? 89 : 285)))
      const tuftCount = alongRoute && !wooded ? Math.min(175, Math.round(span * depth / 6)) : 0
      for (let n = 0; n < treeCount + tuftCount; n++) {
        const x = left + span * random(), z = top + depth * random()
        if (!inArea([x, z], area.rings) || isBlocked(x, z)) continue
        const plantingTree = n < treeCount
        if (clearways.some(line => beside(x, z, line.points,
          line.kind === 'road' ? (line.width ?? 4.4) * .5 + 2.7 : plantingTree ? 1.65 : 1.1))) continue
        const seed = buildingSeed(area.id) + n * 8191
        if (plantingTree) {
          if (trees.some(([tx, tz]) => (tx - x) ** 2 + (tz - z) ** 2 < 13)) continue
          if (!wooded && !alongRoute && seed % 3 !== 0) continue
          const shrub = !wooded && seed % 4 === 0
          tree(x, z, shrub ? .86 + random() * .63 : 5.8 + random() * (wooded ? 5.5 : 6.7), seed, shrub)
        } else {
          for (let j = 0; j < 3; j++) {
            const height = .24 + random() * .56
            instance(planting.blade, tuft, x + (random() - .5) * .67, y, z + (random() - .5) * .67,
              .5 + random() * .52, height, .5 + random() * .53, random() * Math.PI * 2)
          }
        }
      }
    }

  }
  district.areas.forEach(areaDetails)
  for (const [i, [x, z]] of ([[884, -57], [889.5, -55], [894.8, -61], [881, -62], [898, -58]] as Point[]).entries()) {
    if (!isBlocked(x, z)) tree(x, z, 7.3 + i % 3, 54180 + i * 1987)
  }

  // A paved forecourt with market stalls, inspired by the 2007 photograph.
  patch(walk, [[[-25, -319], [25, -320], [29, -304], [13, -291], [-22, -296], [-25, -319]]], .012)
  const awning = new T.CylinderGeometry(1, 1, 1, 12, 1, true, 0, Math.PI * .47).rotateZ(Math.PI / 2)
  for (const [x, z, long, yaw] of [[-22.9, -307.5, 17.5, -.32], [-9.1, -298.2, 15.4, -.38]]) {
    instance(canopyMetal, awning, x, 3.73, z, long, 1.11, 1.60, yaw)
  }

  const { finishFacade } = facadeMaterials(sky.windows)
  const loggias = loggiaFacades(box)
  const art = wallArt()
  // Place the same paint material on walls running in any direction.
  function stamp(a: Point, b: Point, low: number, high: number, run: ReturnType<typeof art.run>) {
    const length = Math.hypot(b[0]-a[0], b[1]-a[1])
    if (length < .1 || high <= low) return
    const tile = run(length,high-low)
    const [x,z] = atFraction(a,b,.5 - tile.width / (2*length))
    const [tx,tz] = atFraction(a,b,.5 + tile.width / (2*length))
    const y = (low+high-tile.height)/2, top = y+tile.height
    quad(art.material, [[x,y,z],[tx,y,tz],[tx,top,tz],[x,top,z]],tile.w,tile.h,tile.u,tile.v)
  }
  for (const [i, barrier] of barriers.entries()) {
    if (barrier.kind !== 'wall' || barrier.height < .68) continue
    const [x,z] = barrier.a, [tx,tz] = barrier.b
    const length = Math.hypot(tx-x,tz-z)
    if (length < 2.45) continue
    const dx=(tx-x)/length,dz=(tz-z)/length
    const panels=Math.max(1,Math.floor(length/5.05))
    const front = art.run(i*104729), back = art.run(i*17417+13579)
    for (let panel=0; panel<panels; panel++) for (const side of [-1,1]) {
      const centre=(panel+.5)*length/panels, half=Math.min(length/panels*.42,2.1)*side
      const lift=side*(barrier.thickness/2+.011)
      const left: Point=[x+dx*(centre-half)-dz*lift,z+dz*(centre-half)+dx*lift]
      const right: Point=[x+dx*(centre+half)-dz*lift,z+dz*(centre+half)+dx*lift]
      stamp(left,right,.08,Math.min(barrier.height-.07,1.45),side>0?front:back)
    }
  }
  const highlightedWalls: Record<string, readonly [face: number, along: number, design: number][]> = {
    'relation/5464969': [[4, .77, 0], [5, .32, 1]],
    'way/23375681': [[17, .50, 2], [15, .55, 3]],
    'way/23156969': [[6, .39, 5], [5, .61, 1]],
    'way/23156966': [[8, .50, 4]],
    'way/23268767': [[8, .49, 2], [13, .11, 3], [19, .37, 5]],
    'way/229619850': [[4, .62, 1]],
    'way/23375369': [[15, .17, 0]],
    'way/23376163': [[15, .71, 4]],
    'way/23156898': [[13, .35, 3]],
  }
  if (splitBuildings) flush(scene)
  for (const building of district.buildings) {
    const replaced = replacements.includes(building.id)
    if (replaced) flush(scene)
    const seed = buildingSeed(building.id)
    const layout = facadeLayout(building)
    const [left, north, right, south] = extent(building.rings[0])
    const size = Math.max(right - left, south - north)
    const estimated = layout === 'service' ? 1 : layout === 'shop' ? 2
      : size > 36 && (building.kind === 'apartments' || building.street?.includes('Сикейроса')) ? 9 : 3
    const levels = building.levels ?? (building.height ? Math.max(1, Math.round(building.height / 3.1)) : estimated)
    const height = Math.min(95, building.height ?? (levels * 2.98 + .72))
    const support = building.kind === 'roof' || building.kind === 'canopy'
    const floor = support ? height - .32 : .04
    const { material, tint, bay, balcony, pattern, paintedBay } = finishFacade(building, layout, seed)
    const frontage = building.street === 'улица Сикейроса'
    const hasBalconies = levels >= 7 && frontage
    const window = upperWindow(layout)
    const stories = support ? 1 : levels
    const storyHeight = (height - floor) / stories
    patch(roof, building.rings, height)
    const passageways=buildingPassages.get(building.id)??[]
    const plan = passageways.length ? polygon(building.rings) : undefined
    const roofCorners=plan?.getAttribute('position')
    const roofFaces=plan?.getIndex()
    for (const passage of passageways) {
      const cap=passage.height
      const half=passage.width/2
      const face = (a: Point,b: Point, base: number, top: number, material: T.Material) =>
        quad(material,[[a[0],base,a[1]],[b[0],base,b[1]],[b[0],top,b[1]],[a[0],top,a[1]]],
          Math.hypot(b[0]-a[0],b[1]-a[1])/2,(top-base)/2)
      for (const side of [-half,half]) {
        const a=throughPoint(passage,0,side), b=throughPoint(passage,1,side)
        for (const [lo,hi] of crossingIntervals(a,b,building.rings,inArea)) {
          face(atFraction(a,b,lo),atFraction(a,b,hi),.22,cap,underpassWalls)
          face(atFraction(a,b,lo),atFraction(a,b,hi),.032,.22,concrete)
        }
      }
      const [start,end] = passage.inside
      for (const side of [-1,1]) {
        const at = (t: number) => throughPoint(passage,start+(end-start)*t,side*(half-.019))
        // Horizontal tangent crossed with up must point back into the tunnel.
        stamp(at(.5+.18*side),at(.5-.18*side),.73,Math.min(cap-.3,2.38),
          art.run(seed+Math.floor(passage.from[0]*2)+side*7589))
      }
      if (roofCorners && roofFaces) for (let j=0;j<roofFaces.count;j+=3) {
        const tri:Point[]=[j,j+1,j+2].map(k=>roofFaces.getX(k)).map(k=>[roofCorners.getX(k),roofCorners.getZ(k)])
        const [first,...edges]=clipPassageFace(passage,tri).map(([x,z]):Vertex=>[x,cap,z])
        for (let k=1;k<edges.length;k++) quad(underpassCeiling,[first,edges[k-1],edges[k],edges[k]])
      }
      const [x,z]=throughPoint(passage,(passage.inside[0]+passage.inside[1])/2)
      const yaw=Math.atan2(passage.from[1]-passage.to[1],passage.to[0]-passage.from[0])
      if (!passage.drive) {
        box(iron,x,cap-.045,z,.61,.09,.27,yaw)
        box(paper,x,cap-.095,z,.43,.014,.15,yaw)
      }
    }
    plan?.dispose()
    for (const ring of building.rings) {
      for (let i = 1; i < ring.length; i++) {
        const [x, z] = ring[i - 1], [tx, tz] = ring[i]
        const length = Math.hypot(tx - x, tz - z)
        if (length < .06) continue
        const units = Math.max(1, Math.round(length / bay))
        const angle = Math.atan2(z - tz, tx - x)
        const nx = (z - tz) / length, nz = (tx - x) / length
        const mx = (x + tx) / 2, mz = (z + tz) / 2
        const outward = inArea([mx + nx * .4, mz + nz * .4], building.rings) ? -1 : 1
        const openings=wallOpenings([x,z],[tx,tz],passageways)
        const wall=partitionWall(openings).map(slice=>{
          const at=atFraction([x,z],[tx,tz],(slice.start+slice.end)/2)
          const cap=slice.open ? passageways.find(p=>insidePassage(p,at))?.height : undefined
          return {...slice,cap:cap??0}
        })
        const nearOpening=(first:number,last:number)=>openings.some(([lo,hi])=>
          first/units<hi+.5/length && last/units>lo-.5/length)
        const reconstructed = openings.length===0 && ring === building.rings[0] &&
          loggias(building.id, [x, z], [tx, tz], nx * outward, nz * outward, levels, height, seed + i * 23)
        const phase = (seed + i * 17) % 4
        const ink = (seed ^ Math.imul(i, 13477)) >>> 0
        const curated = highlightedWalls[building.id]?.find(([face]) => face === i)
        let painted: { first: number; last: number } | undefined
        const musicPanels: { first: number; last: number }[] = []
        if (!support && ring === building.rings[0] && length > 4.7) {
          const apt = layout !== 'metro' && layout !== 'shop'
          const random = randomSeed(ink)
          const normalX = nx * outward, normalZ = nz * outward
          const point = (u: number, y: number, depth: number): Vertex => [
            T.MathUtils.lerp(x, tx, u / length) + normalX * depth,
            y,
            T.MathUtils.lerp(z, tz, u / length) + normalZ * depth,
          ]
          function decal(mat: T.Material, a: number, b: number, bottom: number, top: number, depth: number,
            u = 0, v = 0, w = 1, h = 1) {
            const left = point(outward === 1 ? a : b, bottom, depth)
            const right = point(outward === 1 ? b : a, bottom, depth)
            const upperRight: Vertex = [right[0], top, right[2]]
            const upperLeft: Vertex = [left[0], top, left[2]]
            quad(mat, [left, right, upperRight, upperLeft], w, h, u, v)
          }
          const run = art.run(ink)
          if (!openings.length && !reconstructed && (curated || apt && ink % (frontage ? 13 : 33) === 0)) {
            const design = curated?.[2] ?? (ink >>> 6) % 6
            const cells = design === 5 || length / units > 3.75 ? 1 : Math.min(units, 2)
            const aim = curated?.[1] ?? (.18 + ((ink >>> 11) % 60) / 100)
            const first = T.MathUtils.clamp(Math.round(aim * units - cells / 2), 0, units - cells)
            const center = (first + cells / 2) * length / units
            const width = Math.min(length * cells / units - .32, design === 5 ? 2.18 : (curated ? 4.42 : 3.64))*(.8+random()*.2)
            const low = floor + .12+random()*.46, high = Math.min(floor+storyHeight*.95,low+width*(.62+random()*.38))
            if (high - low > 1) {
              painted = { first, last: first + cells }
              const tile = run(width,high-low,[1,3,6,9,4,0][design])
              const base = (low+high-tile.height)/2
              decal(art.material,center-tile.width/2,center+tile.width/2,base,base+tile.height,.013,tile.u,tile.v,tile.w,tile.h)
            }
          }
          function piece(j:number, left:number, right:number, low:number, high:number, depth:number) {
            const tier=(ink+j)%4
            const width=Math.min(5.36,(right-left)*((tier===2?.66:.79)+random()*.2))
            const tile=run(width,(high-low)*(.72+random()*.26))
            const a=left+(right-left-tile.width)*random()
            const rise=[.07,.42,.78,.02][tier]+random()*.19
            const base=low+(high-low-tile.height)*rise
            decal(art.material,a,a+tile.width,base,base+tile.height,depth,tile.u,tile.v,tile.w,tile.h)
          }
          if (reconstructed) {
            for (const [j,p] of reconstructed.entries()) piece(j,p.left,p.right,p.low,p.high,p.depth)
          } else if (layout !== 'metro') {
            // Reserve whole ground-floor bays on the facade atlas. Vary scale and
            // baseline within each free panel without crossing a door or mural.
            const count = Math.max(1,Math.floor(length/12))
            const pitch = length/units
            for (let j=0;j<count;j++) {
              const start=Math.floor(j*units/count), end=Math.floor((j+1)*units/count)
              const clear=(k:number) => {
                if (nearOpening(k,k+1)) return false
                if (painted && k>=painted.first && k<painted.last) return false
                const col=(phase+k)%4
                if (layout==='service') return col%2===1
                return !apt || layout==='civic' || col!==0
              }
              const options=Array.from({length:end-start},(_,i)=>start+i).filter(clear)
              if (!options.length) continue
              const wide=options.filter(k=>k+1<end && clear(k+1))
              const cells=wide.length && (pitch<2.64 || (ink+j)%4===3) ? 2 : 1
              const pool=cells===2?wide:options
              const first=pool[Math.floor(random()*pool.length)], last=first+cells
              piece(j,first*pitch+.1,last*pitch-.1,floor+.17,floor+storyHeight*.94,.018)
              musicPanels.push({first,last})
            }
          }
        }
        if (reconstructed) continue
        for (let level = 0; level < stories; level++) {
          const bottom = floor + level * storyHeight
          const top = bottom + storyHeight
          // The top row of the atlas contains entrances and plinths.
          // Whole atlas repeats carry a stable floor ID for the evening lights.
          const row = level === 0 ? 3 : ((seed >>> 4) + level * 11 + i) % 3 + 4*(level + seed%67)
          if (frontage && window && level > 0 && length > 2.8 && wall.every(slice=>bottom>=slice.cap)) {
            const jambDepth = .13
            const pos = (u: number, v: number, depth = 0): Vertex => [
              T.MathUtils.lerp(x, tx, u / units) - nx * depth * outward,
              bottom + v * storyHeight,
              T.MathUtils.lerp(z, tz, u / units) - nz * depth * outward,
            ]
            const face = (u: number, v: number, right: number, top: number, color: T.Color, depth = 0) =>
              quad(material, [pos(u, v, depth), pos(right, v, depth), pos(right, top, depth), pos(u, top, depth)],
                right - u, top - v, phase + u, row + v, color)
            const opening = (window.width + 12) / 512
            const low = 1 - (window.y + window.height + 7) / 256
            const high = 1 - (window.y - 7) / 256
            for (let k = 0; k < units; k++) {
              const center = k + .5
              const left = center - opening, right = center + opening
              const color = tint(level, stories, k, i)
              face(k, 0, k + 1, low, color)
              face(k, high, k + 1, 1, color)
              face(k, low, left, high, color)
              face(left, low, right, high, color, jambDepth)
              face(right, low, k + 1, high, color)
              quad(reveal, [pos(left, low), pos(left, low, jambDepth), pos(left, high, jambDepth), pos(left, high)])
              quad(reveal, [pos(right, low, jambDepth), pos(right, low), pos(right, high), pos(right, high, jambDepth)])
              quad(reveal, [pos(left, high), pos(left, high, jambDepth), pos(right, high, jambDepth), pos(right, high)])
              quad(sill, [pos(left, low, jambDepth), pos(left, low), pos(right, low), pos(right, low, jambDepth)])
              if (layout !== 'ship') {
                const p = pos(center, low, -.041)
                box(sill, p[0], p[1], p[2], (right - left) * length / units + .065, .055, .14, angle)
              }
            }
          } else {
            const panel = (first: number, right: number, surface = material, u = phase + first, v = row) => {
              if (first === right) return
              for (const slice of wall) {
                const left=Math.max(first,slice.start*units), rightEdge=Math.min(right,slice.end*units)
                const base=Math.max(bottom,slice.cap)
                if (rightEdge-left<1e-5 || top-base<1e-5) continue
                const ax=T.MathUtils.lerp(x,tx,left/units), az=T.MathUtils.lerp(z,tz,left/units)
                const bx=T.MathUtils.lerp(x,tx,rightEdge/units), bz=T.MathUtils.lerp(z,tz,rightEdge/units)
                const rise=(base-bottom)/storyHeight
                quad(surface,[[ax,base,az],[bx,base,bz],[bx,top,bz],[ax,top,az]],
                  rightEdge-left,1-rise,u+left-first,v+rise,tint(level,stories,first,i))
              }
            }
            if (level === 0 && (painted || musicPanels.length)) {
              let from=0
              const blank = (painted ? [...musicPanels, painted] : musicPanels).sort((a,b)=>a.first-b.first)
              for (const range of blank) {
                panel(from,range.first)
                panel(range.first,range.last,paintedBay(),0,0)
                from=range.last
              }
              panel(from,units)
            } else {
              const band = level === 0 || stories === 1 ? units : Math.max(2, Math.ceil(units / 6))
              for (let first = 0; first < units; first += band) panel(first, Math.min(first + band, units))
            }
          }

          if (layout === 'ship' && level > 0 && length > 1.4) {
            box(stringcourse, mx + nx * .04 * outward, top - storyHeight * .657,
              mz + nz * .04 * outward, length, storyHeight * .064, .17, angle)
          }
        }
        if (layout === 'metro' && length > 1.5) {
          box(stringcourse, mx + nx * .09 * outward, floor + storyHeight,
            mz + nz * .09 * outward, length, .18, .32, angle)
        }
        if (height > 10 && length > 6) {
          box(roof, (x + tx) / 2, height - .12, (z + tz) / 2, length + .04, .30, .29, angle)
        }
        if (hasBalconies && ring === building.rings[0] && length >= 11 && (pattern > 2 || Math.abs(tx - x) > length * .53)) {
          for (let k = 1 + seed % 2; k < units - 1; k += seed % 3 + 2) {
            const f = (k + .5) / units
            const bx = T.MathUtils.lerp(x, tx, f), bz = T.MathUtils.lerp(z, tz, f)
            for (let level = 1; level < levels; level++) {
              const y = height * level / levels + .42
              box(concrete, bx + nx * .42 * outward, y, bz + nz * .42 * outward, 1.72, .13, .9, angle)
              if (pattern === 3 && level % 4 === 2) {
                box(shelterGlass, bx + nx * .77 * outward, y + 1.08, bz + nz * .77 * outward, 1.71, 1.31, .092, angle)
                box(iron, bx + nx * .84 * outward, y + 1.06, bz + nz * .84 * outward, .051, 1.34, .082, angle)
              }
              box(balcony, bx + nx * .81 * outward, y + .37, bz + nz * .81 * outward, 1.72, .64, .11, angle)
            }
          }
        }
      }
    }
    if (replaced) flush(originals)
    else if (splitBuildings) {
      const house = new T.Group()
      house.name = [building.street, building.number, building.id].filter(Boolean).join(' ')
      house.userData.osm = building.id
      flush(house)
      scene.add(house)
    }
  }

  for (const {a,b,half} of asphaltStrips) strip([a,b], asphalt, half*2, .055)
  for (const {points,kind} of sidewalkLines) {
    strip(points, kind === 'pedestrian' || kind === 'steps' ? terrain.paving : walk, walkWidth(kind), .030, 'all')
  }
  for (const line of district.lines) {
    const { points, kind, width = 4.4 } = line
    if (kind === 'road') {
      if (!isMainRoad(line)) strip(points, serviceRoad, width, .045, 'main')
      if (line.name !== 'улица Сикейроса') continue
      for (let i = 1; i < points.length; i++) {
        const [x, z] = points[i - 1], [tx, tz] = points[i]
        const distance = Math.hypot(tx - x, tz - z)
        if (distance < .04) continue
        const dx = (tx - x) / distance, dz = (tz - z) / distance
        const centre = (step: number): Point => [x + dx * step + dz * .43 * width, z + dz * step - dx * .43 * width]
        const cuts = Math.ceil(distance / .55)
        let run = 0
        for (let part = 0; part < cuts; part++) {
          const start = distance * part / cuts, stop = distance * (part + 1) / cuts
          if (zebraClearance(centre((start + stop) / 2), .38)) continue
          if (start > run) strip([centre(run), centre(start)], medianPaint, .105, .062)
          run = stop
        }
        if (distance > run) strip([centre(run), centre(distance)], medianPaint, .105, .062)
        for (let step = 2.1; step < distance - 1.6; step += 9.1) {
          const at: Point = [x + dx * step, z + dz * step]
          if (zebraClearance(at, 1.45)) box(medianPaint, at[0], .065, at[1], 2.45, .008, .11, Math.atan2(-dz, dx))
        }
      }
    } else if (kind === 'tram') {
      for (const side of [-.75, .75]) strip(points, rail, .095, .067, undefined, side)
    } else if (kind === 'tree_row') {
      for (const [index, [x, z]] of points.entries()) tree(x, z, 6.2 + index % 5, buildingSeed(line.id) + index * 8191)
    }
  }
  // Mapped roads already have asphalt. Only pave the missing links, clipping
  // them at road edges like the other footpaths.
  for (const p of drives) {
    // Continue the entire paved width to the plinth, including the shoulders.
    const [entry, exit] = p.inside.map(t=>throughPoint(p,t))
    strip([entry,exit],p.drive==='footway'?walk:serviceRoad,p.width,.047,'main')
    if (p.drive==='shortcut') strip([p.from,p.to],serviceRoad,4.35,.039,'all')
    if (p.drive==='footway') strip([p.from,p.to],walk,3.35,.034,'all')
  }
  for (const route of groundPassageRoutes) {
    const points=route.filter((point,i)=>!i || Math.hypot(point[0]-route[i-1][0],point[1]-route[i-1][1])>.06)
    const normals=points.slice(1).map((b,i)=>{
      const x=b[0]-points[i][0],z=b[1]-points[i][1],length=Math.hypot(x,z)
      return [-z/length,x/length] as Point
    })
    const verge=points.map(([x,z],i)=>{
      const before=normals[Math.max(0,i-1)], after=normals[Math.min(i,normals.length-1)]
      const scale=1.825/Math.max(.92,1+before[0]*after[0]+before[1]*after[1])
      const nx=(before[0]+after[0])*scale,nz=(before[1]+after[1])*scale
      return [[x+nx,z+nz],[x-nx,z-nz]] as const
    })
    for (let i=1;i<points.length;i++) {
      const [a,d]=verge[i-1],[b,c]=verge[i]
      for (const polygon of outsideRoads([a,b,c,d])) {
        const [first,...edge]=polygon.map(([x,z]):Vertex=>[x,.034,z])
        for (let j=1;j<edge.length;j++) quad(walk,[first,edge[j-1],edge[j],edge[j]])
      }
    }
  }
  for (const line of crossings) strip(crossingWalkway(line), walk, 1.92, .031, 'all')
  for (const { stripes, line } of zebraMarkings) {
    for (const [first, second, end] of [[stripes[0], stripes[1], line.points[0]],
      [stripes.at(-1)!, stripes.at(-2)!, line.points.at(-1)!]] as const) {
      const [x,z] = first.at
      const dx = x-second.at[0], dz = z-second.at[1], length = Math.hypot(dx,dz)
      const reach = Math.min(1.95, Math.max(.9, Math.hypot(end[0]-x,end[1]-z)))
      if (length > .1) strip([first.at, [x+dx/length*reach,z+dz/length*reach]], terrain.paving, zebraWidth, .034, 'all')
    }
  }
  for (const { stripes } of zebraMarkings) for (const stripe of stripes) {
    const [a,b,c,d] = stripeCorners(stripe).map(([x,z]): Vertex => [x,.074,z])
    quad(zebraPaint, [a,b,c,d])
  }

  flush(scene)
  function bench(id: string, origin: Point) {
    const place = benchPlacement(origin, collision.blocked)
    if (!place) return
    const {x,z,yaw} = place
    const c = Math.cos(yaw), s = Math.sin(yaw)
    furniture.push({ ...place, height: 0, id })
    collision.box(x, z, 1.76, .54, 1, yaw)
    if (splitBuildings) return
    box(concrete,x,0,z,2.1,.08,1.03,yaw)
    box(wood, x, .49, z, 1.76, .08, .43, yaw)
    box(wood, x-s*.21, .84, z-c*.21, 1.76, .31, .065, yaw)
    for (const side of [-.65, .65]) box(iron, x+c*side, .25, z-s*side, .135, .48, .32, yaw)
  }

  const lampPaint = matte('#ffda95')
  const lampGlow = canvasTexture(96, 96, ctx => {
    const falloff = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    falloff.addColorStop(0, '#feab5265')
    falloff.addColorStop(.20, '#f9ab5249')
    falloff.addColorStop(.52, '#e5a65021')
    falloff.addColorStop(1, '#df975000')
    ctx.fillStyle = falloff
    ctx.fillRect(0, 0, 96, 96)
  })
  const lampHalo = new T.MeshBasicMaterial({
    map: lampGlow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  })
  function lamp(x: number, z: number, tall = 6.5) {
    furniture.push({ x, z, height:tall })
    collision.circle(x, z, .10, tall)
    if (splitBuildings) return
    box(iron, x, tall / 2, z, .14, tall, .14)
    box(iron, x, tall - .02, z + 1, .19, .11, 2.13)
    box(lampPaint, x, tall - .06, z + 1.94, .50, .13, .34)
  }

  for (const [x, z] of [[-16.9, -311.7], [4.6, -312.8], [148.8, -11.2], [217, 6.5],
    [320, -26.8], [410.2, -29], [568, -47], [779, -59], [896, -76], [1097, -95], [1224, -137]]) {
    lamp(x, z, 5.1)
  }

  for (const point of district.points) {
    const [x, z] = point.at
    if (point.kind === 'street_lamp') lamp(x, z)
  }
  for (const point of district.points) {
    if (point.kind === 'bench') bench(point.id,point.at)
  }
  flush(originals)
  for (const p of drives) {
    const [a,b] = p.inside
    const length = Math.hypot(p.from[0]-p.to[0],p.from[1]-p.to[1])
    const bulbs = Math.max(2,Math.round((b-a)*length/4))
    const yaw = Math.atan2(p.from[1]-p.to[1],p.to[0]-p.from[0])
    for (let i=0;i<bulbs;i++) {
      const [x,z] = throughPoint(p,a+(b-a)*(i+.5)/bulbs)
      instance(lampHalo,shadeGeometry,x,.077,z,6,1,p.width,yaw)
    }
  }
  for (const {x,z,height} of furniture) {
    if (height) instance(lampHalo, shadeGeometry, x, .079, z + 1.66, height * 1.75, 1, height * 1.47)
  }
  for (const [index, point] of district.points.filter(point => point.kind !== 'gate').entries()) {
    const [x, z] = point.at
    if (point.kind === 'tree') tree(x, z, 5.9 + index % 6, buildingSeed(point.id))
    else if (point.kind === 'waste_basket') {
      box(iron,x,.06,z,.38,.12,.38)
      box(green,x,.36,z,.33,.56,.33)
      box(iron,x,.63,z,.39,.052,.39)
      box(kioskMetal,x,.662,z,.31,.014,.31)
      for (const dx of [-.175,.175]) box(green,x+dx,.69,z,.03,.28,.35)
      box(green,x,.84,z,.40,.044,.39)
      collision.box(x,z,.4,.4,.86)
    } else if (point.kind === 'telephone') {
      box(paper, x, .40, z, .37, .79, .36)
      collision.box(x,z,.37,.36,.8)
    }
  }

  function labelTexture(text: string, fg: string, bg: string) {
    return canvasTexture(768, 156, ctx => {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 768, 156)
      ctx.strokeStyle = '#ffffff84'
      ctx.lineWidth = 2
      ctx.strokeRect(8, 8, 752, 140)
      ctx.fillStyle = fg
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 48px Arial'
      ctx.fillText(text, 384, 78, 713)
    })
  }

  function label(text: string, fg: string, bg: string, width: number) {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: labelTexture(text, fg, bg), depthWrite: false, fog: true }))
    sprite.scale.set(width, width * .2031, 1)
    return sprite
  }

  function kiosk(x: number, z: number, title: string, color: string) {
    collision.box(x, z, 3.15, 1.85, 2.50)
    box(kioskMetal, x, 1.19, z, 3.15, 2.38, 1.85)
    box(kioskMetal, x, 2.44, z, 3.39, .12, 2.14)
    box(shopGlass, x, 1.43, z + .93, 2.78, 1.44, .035)
    box(warmPaper, x, 1.86, z + .96, 2.60, .027, .04)
    const magazines = ['#9e4b36', '#b9aba4', '#caa765', '#56768e', '#41645e', '#bccaaf'].map(matte)
    for (let shelf = 0; shelf < 2; shelf++) for (let slot = 0; slot < 10; slot++) {
      const ink = magazines[(slot * 7 + shelf * 4) % magazines.length]
      box(ink, x - 1.12 + slot * .25, 1.07 + shelf * .40, z + .96, .17, .22, .012)
    }
    stamp([x+1.26,z-.933],[x-1.26,z-.933],.42,1.76,art.run(Math.round(x*999)))
    const sign = new T.Mesh(crownGeometry, new T.MeshBasicMaterial({ map: labelTexture(title, '#fff3d7', color) }))
    sign.position.set(x, 2.21, z + .95)
    sign.scale.set(2.75, .33, 1)
    scene.add(sign)
  }
  kiosk(-15.4, -314.3, 'ГАЗЕТЫ И ЖУРНАЛЫ', '#763d30')
  kiosk(1.9, -316.1, 'CD · MP3 · КАССЕТЫ', '#344e62')

  addVehicles(scene)
  const updateSignals = addTransit(scene, collision)
  addPassages(scene, collision.blocked, art)

  for (const [index, stage] of stages.entries()) {
    const [x, z] = stage.at
    const board = label(stage.label, '#fff1d1', '#263f50', index === 3 ? 8.8 : 6.5)
    board.position.set(x, 2.49, z)
    scene.add(board)
    signs.push(board)
    const group = new T.Group()
    group.position.set(x, .14, z)
    const sheet = new T.Mesh(new T.RingGeometry(.64, .86, 32), stripe)
    sheet.rotation.x = -Math.PI / 2
    group.add(sheet)
    const beacon = new T.Mesh(new T.CylinderGeometry(.10, .16, .32, 8), matte('#ffb76a'))
    beacon.position.y = 1.11
    group.add(beacon)
    const stem = new T.Mesh(boxGeometry, iron)
    stem.scale.set(.17, .97, .17)
    stem.position.y = .49
    group.add(stem)
    group.visible = false
    scene.add(group)
    markers.push(group)
  }
  addCourtyards(box, patch, collision, courtyard,
    (a,b) => strip([a,b], walk, 1.1, .018, 'all'),
    ([x,z],seed) => tree(x,z,.89+(seed%7)*.055,seed,true))
  const yardProps = addYardProps(scene, collision)

  flush(scene)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const updateSpirits = buildSpirits(scene)
  return {
    scene, markers, originals, paint: art.material, furniture, collision, sportCollision, skatePavement: terrain.path, finds: yardProps.finds,
    blocked(x: number,z: number,y?: number,radius?: number) {
      return collision.blocked(x,z,y,radius) || (bright && sportCollision.blocked(x,z,y,radius))
    },
    sky,
    setSkating(skating: boolean, weather: SkateSky = 'evening') {
      sky.set(skating ? weather : 'evening')
      lampHalo.opacity = sky.windows.value
      underpassWalls.emissive.set('#ae8b77')
      underpassWalls.emissiveIntensity = .065 * sky.windows.value
      const palette = sky.windows.value > .5 ? ['#898ca8','#7d83a4','#7b86aa','#7784a6'] : skating ? ['#e0e1c3', '#e2e7cb', '#d8ddc8', '#d1dbc1'] : ['#9aab91', '#9eb095', '#8c9f92', '#a3aa92']
      planting.leaves.forEach((leaf, index) => leaf.color.set(palette[index]))
      if (bright === skating) return
      bright = skating
      signs.forEach(sign => { sign.visible = !skating })
      if (skating) markers.forEach(marker => { marker.visible = false })
    },
    update(player: { x: number; z: number }, seconds: number) {
      if (!reducedMotion) water.uniforms.waterTime.value = seconds
      updateSignals(seconds)
      yardProps.update(reducedMotion ? 0 : seconds)
      updateSpirits(player, seconds, !bright)
    },
  }
}
