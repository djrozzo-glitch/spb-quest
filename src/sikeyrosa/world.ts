import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, randomSeed } from '../facade'
import { district, extent, inArea, stages, type Area, type Building, type Point } from './district'

type Vertex = readonly [number, number, number]
type Batch = { vertices: number[]; uv: number[] }
const boxGeometry = new T.BoxGeometry(1, 1, 1)
const trunkGeometry = new T.CylinderGeometry(.36, .54, 1, 6)
const canopyGeometry = new T.IcosahedronGeometry(.65, 1)

const standard = (color: string, map?: T.Texture) =>
  new T.MeshStandardMaterial({ color, map, roughness: .93, side: T.DoubleSide })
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

function repeat(texture: T.Texture) {
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

type Paint = { face: string; seam: string; edge: string; window: string; type: 'panel' | 'brick' | 'civic' | 'glass' | 'blank' }

const finishes: Record<string, Paint[]> = {
  slab: [
    { face: '#bab9ad', seam: '#797e83', edge: '#d3cdc0', window: '#3d4b60', type: 'panel' },
    { face: '#b6b1a2', seam: '#858177', edge: '#d3c8ae', window: '#425465', type: 'panel' },
    { face: '#a9a89e', seam: '#717782', edge: '#c2c0ae', window: '#43516a', type: 'panel' },
  ],
  tower: [
    { face: '#b4a48e', seam: '#7d827c', edge: '#c9baa3', window: '#425367', type: 'panel' },
    { face: '#afaaad', seam: '#757587', edge: '#c8c0b0', window: '#4b5265', type: 'panel' },
  ],
  brick: [{ face: '#aa796f', seam: '#88635b', edge: '#c8a286', window: '#46516a', type: 'brick' }],
  civic: [{ face: '#b4aaa0', seam: '#817a77', edge: '#ccc7b3', window: '#465871', type: 'civic' }],
  shop: [{ face: '#a39885', seam: '#6d665e', edge: '#c1ad88', window: '#526181', type: 'glass' }],
  metro: [{ face: '#aaa5a1', seam: '#75747f', edge: '#c7bcb1', window: '#426b75', type: 'glass' }],
  service: [{ face: '#998573', seam: '#625a57', edge: '#baa591', window: '#50535e', type: 'blank' }],
}

function facadeMaterial(paint: Paint, seed: number, tint = '#ffffff') {
  const random = randomSeed(seed)
  function tile(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = paint.face
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 1900; i++) {
      ctx.fillStyle = i % 2 ? '#faf1df19' : '#33394b18'
      ctx.fillRect(random() * 256, random() * 256, 1 + random() * 5, 1 + random() * 3)
    }
    if (paint.type === 'brick') {
      ctx.strokeStyle = '#ebdfb34e'
      ctx.lineWidth = 1.3
      for (let y = 0; y < 256; y += 13) {
        ctx.beginPath()
        ctx.moveTo(0, y); ctx.lineTo(256, y)
        for (let x = y % 26 ? 16 : 0; x < 256; x += 32) { ctx.moveTo(x, y); ctx.lineTo(x, y + 13) }
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = paint.seam
      ctx.fillRect(0, 0, 256, 3); ctx.fillRect(0, 0, 3, 256)
      ctx.fillStyle = '#fdf0d360'
      ctx.fillRect(0, 3, 256, 1.8); ctx.fillRect(3, 0, 1.8, 256)
    }
    if (paint.type === 'blank') {
      ctx.fillStyle = paint.seam
      ctx.fillRect(18, 38, 219, 186)
      for (let x = 24; x < 235; x += 12) ctx.fillRect(x, 43, 2, 175)
      return
    }
    const wide = paint.type === 'glass'
    const w = wide ? 203 : paint.type === 'civic' ? 154 : 133
    const h = wide ? 158 : 121
    const x = (256 - w) / 2
    const y = wide ? 53 : 56
    ctx.fillStyle = '#2c2d38a0'
    ctx.fillRect(x - 10, y - 9, w + 18, h + 21)
    ctx.fillStyle = paint.edge
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12)
    const pane = ctx.createLinearGradient(0, y, w, y + h)
    pane.addColorStop(0, paint.window); pane.addColorStop(1, '#263747')
    ctx.fillStyle = pane
    ctx.fillRect(x, y, w, h)
    if (random() > .87) {
      ctx.fillStyle = '#deaa68'
      ctx.fillRect(x + 5, y + 6, w * .43, h - 13)
    }
    ctx.fillStyle = paint.edge
    ctx.fillRect(x + w * .51, y, 4, h)
    ctx.fillRect(x, y + h * .66, w, 3)
    ctx.fillRect(x - 11, y + h + 5, w + 22, 5)
    if (paint.type === 'panel' || paint.type === 'civic') {
      ctx.fillStyle = '#514e4d2e'
      ctx.fillRect(x - 13, y + h + 16, w + 26, 12)
    }
  }
  const atlas = repeat(canvasTexture(512, 512, ctx => {
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        ctx.save()
        ctx.translate(column * 128, row * 128)
        ctx.scale(.5, .5)
        tile(ctx)
        ctx.restore()
      }
    }
  }))
  atlas.repeat.set(.25, .25)
  return standard(tint, atlas)
}

function profile(building: Building) {
  const { kind, material } = building
  if (kind === 'train_station') return 'metro'
  if (kind === 'retail' || kind === 'store' || kind === 'commercial' || kind === 'pavilion') return 'shop'
  if (['school', 'hospital', 'kindergarten', 'college', 'public', 'civic'].includes(kind)) return 'civic'
  if (['garage', 'garages', 'service', 'shed', 'roof', 'kiosk'].includes(kind)) return 'service'
  if (material === 'brick') return 'brick'
  return (building.levels ?? 0) >= 13 ? 'tower' : 'slab'
}

export function buildWorld() {
  const scene = new T.Scene()
  scene.background = new T.Color('#8395ad')
  scene.fog = new T.FogExp2('#8694a9', .00215)
  scene.add(new T.HemisphereLight('#c1daef', '#695d64', 2.12))
  const sun = new T.DirectionalLight('#ffe2b3', 1.55)
  sun.position.set(-300, 145, -260)
  scene.add(sun)
  const sky = new T.Mesh(new T.SphereGeometry(1950, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: {
      zenith: { value: new T.Color('#354768') },
      horizon: { value: new T.Color('#b7a2a3') },
    },
    vertexShader: 'varying vec3 skyPosition; void main(){skyPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec3 skyPosition; uniform vec3 zenith; uniform vec3 horizon;
      void main() {
        vec3 ray=normalize(skyPosition);
        float h=pow(max(0.,ray.y),.39);
        float sun=pow(max(0.,dot(ray,normalize(vec3(-.78,.1,-.5)))),18.);
        gl_FragColor=vec4(mix(horizon,zenith,h)+vec3(.14,.061,.013)*sun,1.);
        #include <colorspace_fragment>
      }`,
  }))
  sky.position.set(550, 0, -100)
  scene.add(sky)

  const asphalt = standard('#575b66')
  const walk = standard('#a8a29e')
  const serviceRoad = standard('#7c7980')
  const medianPaint = standard('#d9ccab')
  const rail = standard('#625e60')
  const iron = standard('#535a65')
  const concrete = standard('#a49da0')
  const wood = standard('#7b5646')
  const shelterGlass = standard('#748d9f')
  const balconyPaint = standard('#95979a')
  const signalLight = matte('#d48763')
  const paper = matte('#e5c99a')
  const stripe = matte('#fff1c2')
  const green = standard('#566b5c')
  const foliage = ['#687e65', '#536f62', '#7f8967', '#516455'].map(c => standard(c))
  const roof = standard('#66686f')
  const markers: T.Group[] = []
  const batches = new Map<T.Material, Batch>()
  const patches = new Map<T.Material, T.BufferGeometry[]>()
  const props = new Map<T.Material, Map<T.BufferGeometry, T.Matrix4[]>>()
  const quaternion = new T.Quaternion(), axis = new T.Vector3(0, 1, 0)

  function quad(material: T.Material, vertices: readonly [Vertex, Vertex, Vertex, Vertex], u = 1, v = 1) {
    let batch = batches.get(material)
    if (!batch) batches.set(material, batch = { vertices: [], uv: [] })
    const tex = [[0, 0], [u, 0], [u, v], [0, v]]
    for (const index of [0, 1, 2, 0, 2, 3]) {
      batch.vertices.push(...vertices[index])
      batch.uv.push(...tex[index])
    }
  }

  function patch(material: T.Material, rings: Point[][], y: number) {
    let batch = patches.get(material)
    if (!batch) patches.set(material, batch = [])
    const geom = polygon(rings).translate(0, y, 0)
    batch.push(geom)
  }

  function instance(material: T.Material, geometry: T.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0) {
    let kinds = props.get(material)
    if (!kinds) props.set(material, kinds = new Map())
    let matrices = kinds.get(geometry)
    if (!matrices) kinds.set(geometry, matrices = [])
    matrices.push(new T.Matrix4().compose(new T.Vector3(x, y, z), quaternion.setFromAxisAngle(axis, yaw), new T.Vector3(sx, sy, sz)))
  }

  const box = (mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
    instance(mat, boxGeometry, x, y, z, w, h, d, yaw)

  function strip(points: readonly Point[], material: T.Material, width: number, y: number, offset = 0) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [tx, tz] = points[i]
      const dx = tx - x, dz = tz - z, length = Math.hypot(dx, dz)
      if (length < .04) continue
      const ox = -dz / length, oz = dx / length
      const left = offset + width / 2, right = offset - width / 2
      quad(material, [[x + ox * left, y, z + oz * left], [tx + ox * left, y, tz + oz * left],
        [tx + ox * right, y, tz + oz * right], [x + ox * right, y, z + oz * right]])
    }
  }

  function fence(a: Point, b: Point, material: T.Material, height: number, depth: number) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz)
    if (length < .2) return
    const angle = Math.atan2(-dz, dx)
    box(material, (a[0] + b[0]) / 2, height * .77, (a[1] + b[1]) / 2, length, .073, depth, angle)
    for (let t = 0; t < length; t += 1.38) {
      const f = t / length
      box(material, a[0] + dx * f, height * .5, a[1] + dz * f, depth, height, depth, angle)
    }
  }

  function tree(x: number, z: number, size: number, index: number) {
    instance(wood, trunkGeometry, x, size * .49, z, .43, size * .98, .43)
    instance(foliage[index % foliage.length], canopyGeometry, x, size * .85, z, size * .66, size * .59, size * .66, index)
    if (size > 6) instance(foliage[(index + 1) % foliage.length], canopyGeometry, x + 1.3, size * .71, z - .6, size * .42, size * .48, size * .44)
  }

  const earth = standard('#8d897f', repeat(canvasTexture(128, 128, ctx => {
    const random = randomSeed(1218)
    ctx.fillStyle = '#d3cab7'
    ctx.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 2800; i++) {
      ctx.fillStyle = i % 2 ? '#fff3d827' : '#50555b1e'
      ctx.fillRect(random() * 128, random() * 128, 1 + random() * 3, 1 + random() * 2)
    }
  })))
  earth.map!.repeat.set(140, 82)
  const [x0, z0, x1, z1] = district.bounds
  const ground = new T.Mesh(new T.PlaneGeometry(x1 - x0 + 240, z1 - z0 + 240), earth)
  ground.position.set((x0 + x1) / 2, -.02, (z0 + z1) / 2)
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const surfaces: Record<string, [T.Material, number]> = {
    grass: [standard('#737c62'), .001],
    park: [standard('#6f7b67'), .002],
    wood: [standard('#687765'), .003],
    parking: [serviceRoad, .018],
    water: [standard('#526e84'), .005],
    playground: [standard('#a88778'), .021],
    fitness_station: [standard('#9c8074'), .022],
    pitch: [standard('#617c66'), .024],
    track: [standard('#8e6d65'), .012],
    plaza: [walk, .025],
  }

  function areaDetails(area: Area, index: number) {
    const [material, y] = surfaces[area.kind]
    patch(material, area.rings, y + (index % 17) * .000028)
    const [left, top, right, bottom] = extent(area.rings[0])
    const cx = (left + right) / 2, cz = (top + bottom) / 2
    const random = randomSeed(index + 8913)
    if (area.kind === 'wood') {
      const count = Math.min(24, Math.round((right - left) * (bottom - top) / 175))
      for (let n = 0; n < count; n++) {
        const x = left + (right - left) * random(), z = top + (bottom - top) * random()
        if (inArea([x, z], area.rings)) tree(x, z, 4.6 + 4.5 * random(), index + n)
      }
    }
    if ((area.kind === 'playground' || area.kind === 'fitness_station') && inArea([cx, cz], area.rings)) {
      for (const side of [-1, 1]) box(iron, cx + side * 1.55, 1.12, cz, .09, 2.24, .10)
      box(iron, cx, 2.24, cz, 3.18, .085, .10)
      box(wood, cx, .71, cz, .95, .10, .39)
      for (const side of [-1, 1]) box(iron, cx + side * .34, 1.49, cz, .032, 1.48, .031)
    }
  }
  district.areas.forEach(areaDetails)

  const facadeCache = new Map<string, T.Material>()
  function wallFinish(building: Building, index: number) {
    const type = profile(building)
    const choices = finishes[type]
    const colour = building.colour
    const tint = colour && /^#[0-9a-f]{6}$/i.test(colour) ? new T.Color(colour).lerp(new T.Color('#ffffff'), .63).getStyle() : '#ffffff'
    const variant = index % (choices.length * 3)
    const key = [type, variant, tint].join('/')
    let material = facadeCache.get(key)
    if (!material) {
      material = facadeMaterial(choices[variant % choices.length], variant + 201, tint)
      facadeCache.set(key, material)
    }
    return material
  }

  for (const [index, building] of district.buildings.entries()) {
    const [left, north, right, south] = extent(building.rings[0])
    const size = Math.max(right - left, south - north)
    const estimated = profile(building) === 'service' ? 1 : profile(building) === 'shop' ? 2
      : size > 36 && (building.kind === 'apartments' || building.street?.includes('Сикейроса')) ? 9 : 3
    const levels = building.levels ?? (building.height ? Math.max(1, Math.round(building.height / 3.1)) : estimated)
    const height = Math.min(95, building.height ?? (levels * 2.98 + .72))
    const support = building.kind === 'roof' || building.kind === 'canopy'
    const floor = support ? height - .32 : .04
    const material = wallFinish(building, index)
    const hasBalconies = levels >= 7 && building.street === 'улица Сикейроса'
    patch(roof, building.rings, height)
    for (const ring of building.rings) {
      for (let i = 1; i < ring.length; i++) {
        const [x, z] = ring[i - 1], [tx, tz] = ring[i]
        const length = Math.hypot(tx - x, tz - z)
        if (length < .06) continue
        const units = Math.max(1, Math.round(length / (profile(building) === 'shop' ? 3.9 : 3.05)))
        quad(material, [[x, floor, z], [tx, floor, tz], [tx, height, tz], [x, height, z]], units, support ? 1 : levels)
        const angle = Math.atan2(z - tz, tx - x)
        if (height > 10 && length > 6) {
          box(roof, (x + tx) / 2, height - .12, (z + tz) / 2, length + .04, .30, .29, angle)
        }
        if (hasBalconies && ring === building.rings[0] && length >= 11 && Math.abs(tx - x) > length * .53) {
          const nx = (z - tz) / length, nz = (tx - x) / length
          const outward = inArea([(x + tx) / 2 + nx * .4, (z + tz) / 2 + nz * .4], building.rings) ? -1 : 1
          for (let bay = 1 + index % 2; bay < units - 1; bay += index % 3 + 2) {
            const f = (bay + .5) / units
            const bx = T.MathUtils.lerp(x, tx, f), bz = T.MathUtils.lerp(z, tz, f)
            for (let level = 1; level < levels; level++) {
              const y = height * level / levels + .42
              box(concrete, bx + nx * .42 * outward, y, bz + nz * .42 * outward, 1.72, .13, .9, angle)
              box(balconyPaint, bx + nx * .81 * outward, y + .37, bz + nz * .81 * outward, 1.72, .64, .11, angle)
            }
          }
        }
      }
    }
  }

  const sidewalkKinds = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'track', 'crossing'])
  for (const line of district.lines) {
    const { points, kind, width = 4.4 } = line
    if (kind === 'road') {
      strip(points, width < 4.5 && line.name !== 'улица Сикейроса' ? serviceRoad : asphalt, width, .042)
      if (line.name === 'улица Сикейроса') {
        strip(points, medianPaint, .105, .048, -.43 * width)
        for (let i = 1; i < points.length; i++) {
          const [x, z] = points[i - 1], [tx, tz] = points[i]
          const distance = Math.hypot(tx - x, tz - z)
          for (let step = 2.1; step < distance - 1.6; step += 9.1) {
            const f = step / distance
            box(medianPaint, T.MathUtils.lerp(x, tx, f), .049, T.MathUtils.lerp(z, tz, f), 2.45, .01, .11, Math.atan2(z - tz, tx - x))
          }
        }
      }
    } else if (kind === 'tram') {
      for (const side of [-.75, .75]) strip(points, rail, .095, .064, side)
    } else if (sidewalkKinds.has(kind)) {
      strip(points, walk, kind === 'pedestrian' ? 4.0 : kind === 'path' ? 1.22 : 1.78, kind === 'crossing' ? .055 : .033)
      if (kind === 'crossing') {
        for (let i = 1; i < points.length; i++) {
          const [x, z] = points[i - 1], [tx, tz] = points[i]
          const distance = Math.hypot(tx - x, tz - z)
          for (let step = .38; step < distance; step += .72) {
            const f = step / distance
            box(medianPaint, T.MathUtils.lerp(x, tx, f), .066, T.MathUtils.lerp(z, tz, f), .39, .012, 2.09, Math.atan2(z - tz, tx - x))
          }
        }
      }
    } else if (kind === 'tree_row') {
      for (const [index, [x, z]] of points.entries()) tree(x, z, 5.0 + index % 3, index)
    } else {
      const solid = kind === 'wall' || kind === 'retaining_wall' || kind === 'hedge'
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i]
        if (solid) {
          const w = Math.hypot(b[0] - a[0], b[1] - a[1])
          if (w > .1) box(kind === 'hedge' ? green : concrete, (a[0] + b[0]) / 2, .58, (a[1] + b[1]) / 2, w, 1.15, .33, Math.atan2(a[1] - b[1], b[0] - a[0]))
        } else fence(a, b, iron, 1.26, .067)
      }
    }
  }

  function bench(x: number, z: number) {
    box(wood, x, .47, z, 1.76, .08, .43)
    box(wood, x, .84, z + .2, 1.76, .31, .065)
    for (const side of [-.65, .65]) box(iron, x + side, .24, z, .135, .48, .32)
  }

  const lampPaint = matte('#ffda95')
  function lamp(x: number, z: number, tall = 6.5) {
    box(iron, x, tall / 2, z, .14, tall, .14)
    box(iron, x, tall - .02, z + 1, .19, .11, 2.13)
    box(lampPaint, x, tall - .06, z + 1.94, .50, .13, .34)
  }

  for (const [index, point] of district.points.entries()) {
    const [x, z] = point.at
    if (point.kind === 'tree') tree(x, z, 4.7 + index % 5, index)
    else if (point.kind === 'street_lamp') lamp(x, z)
    else if (point.kind === 'bench') bench(x, z)
    else if (point.kind === 'stop' || point.kind === 'shelter') {
      box(iron, x, 1.29, z, .082, 2.58, .08)
      box(paper, x, 2.39, z, .53, .27, .14)
      if (point.kind === 'shelter' || point.name?.includes('Сикейроса')) {
        box(iron, x + 1.45, 2.33, z - 1.0, 2.85, .12, 1.30)
        box(shelterGlass, x + 1.45, 1.20, z - 1.61, 2.72, 2.23, .10)
        for (const offset of [.12, 2.75]) box(iron, x + offset, 1.15, z - 1.0, .10, 2.30, .11)
        bench(x + 1.48, z - 1.27)
      }
    } else if (point.kind === 'traffic_signals') {
      box(iron, x, 1.51, z, .11, 3.02, .11)
      box(iron, x, 2.80, z, .27, .63, .26)
      box(signalLight, x, 2.96, z + .14, .12, .12, .04)
    } else if (point.kind === 'waste_basket' || point.kind === 'telephone') {
      box(point.kind === 'telephone' ? paper : green, x, .40, z, .37, .79, .36)
    }
  }

  function label(text: string, fg: string, bg: string, width: number) {
    const texture = canvasTexture(768, 156, ctx => {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 768, 156)
      ctx.strokeStyle = '#ffffff84'
      ctx.lineWidth = 2
      ctx.strokeRect(8, 8, 752, 140)
      ctx.fillStyle = fg
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.font = '700 48px Arial'
      ctx.fillText(text, 384, 78, 713)
    })
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, depthWrite: false, fog: true }))
    sprite.scale.set(width, width * .2031, 1)
    return sprite
  }

  for (const [index, stage] of stages.entries()) {
    const [x, z] = stage.at
    const board = label(stage.label, '#fff1d1', '#263f50', index === 3 ? 8.8 : 6.5)
    board.position.set(x, 2.49, z)
    scene.add(board)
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

  for (const [material, batch] of batches) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(batch.vertices, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2))
    geometry.computeVertexNormals()
    scene.add(new T.Mesh(geometry, material))
  }
  for (const [material, meshes] of patches) {
    const geometry = mergeGeometries(meshes)
    for (const mesh of meshes) mesh.dispose()
    if (geometry) scene.add(new T.Mesh(geometry, material))
  }
  for (const [material, kinds] of props) {
    for (const [geometry, matrices] of kinds) {
      const rack = new T.InstancedMesh(geometry, material, matrices.length)
      matrices.forEach((matrix, index) => rack.setMatrixAt(index, matrix))
      rack.computeBoundingSphere()
      scene.add(rack)
    }
  }
  return { scene, markers }
}
