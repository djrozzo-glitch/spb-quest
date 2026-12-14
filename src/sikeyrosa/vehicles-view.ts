import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture } from '../facade'
import { carShapes, parkedCars, type ParkedCar } from './vehicles'

type V = readonly [number, number, number]
type Quad = readonly [V, V, V, V]
const finish = (color: string, roughness = .75, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
const rubber = finish('#25282a')
const chrome = finish('#a4aaab', .36, .45)
const trim = finish('#343a3b', .44)
const glass = finish('#45545e', .24, .30)
const headlights = finish('#ddd9b9', .30)
const brakeLights = finish('#a23525', .38)
const indicators = finish('#d28a3b', .31)
const plastic = finish('#242929', .68)
const boxGeometry = new T.BoxGeometry(1, 1, 1)
const tyreGeometry = new T.CylinderGeometry(1, 1, .45, 24).rotateX(Math.PI / 2)
const capGeometry = new T.CylinderGeometry(1, 1, .12, 20).rotateX(Math.PI / 2)
const frameGeometry = new T.CylinderGeometry(.014, .014, 1, 6)
const up = new T.Vector3(0, 1, 0)

function carModel(car: ParkedCar, shadow: T.Material) {
  const group = new T.Group()
  group.position.set(car.x, .01, car.z)
  group.rotation.y = car.yaw
  group.name = car.type === '3221' ? 'ГАЗ-3221' : 'ВАЗ-' + car.type
  const painted = finish(car.color, .43, .19)
  const { width, wheel, axles, belt, glassWidth, profile, cabin: [from, to] } = carShapes[car.type]
  const van = car.type === '3221', sedan = car.type === '2107'
  const half = width / 2
  const lo = profile[0][0], hi = profile[profile.length - 1][0]
  const faces = new Map<T.Material, number[]>()

  function face(material: T.Material, vertices: Quad) {
    let points = faces.get(material)
    if (!points) faces.set(material, points = [])
    for (const index of [0, 1, 2, 0, 2, 3]) points.push(...vertices[index])
  }

  function piece(geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(sx, sy, sz)
    group.add(mesh)
    return mesh
  }
  const box = (material: T.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    piece(boxGeometry, material, x, y, z, sx, sy, sz)

  function line(material: T.Material, a: V, b: V, size = 1) {
    const change = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const pieceMesh = piece(frameGeometry, material, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2, size, change.length(), size)
    pieceMesh.quaternion.setFromUnitVectors(up, change.normalize())
  }

  const body = profile.map(([x, y], i) => {
    const end = i === 0 || i === profile.length - 1
    const outer = half * (end ? .91 : 1)
    const cap = Math.min(y, belt)
    return <V[]>[
      [x, .23, -outer * .91], [x, .34, -outer], [x, cap - .135, -outer], [x, cap, -outer * .92],
      [x, cap, outer * .92], [x, cap - .135, outer], [x, .34, outer], [x, .23, outer * .91],
    ]
  })
  for (let j = 1; j < body.length; j++) {
    for (let i = 0; i < 7; i++) {
      const before = body[j - 1], after = body[j]
      if (i === 3 && j > from && j <= to) continue
      face(painted, [before[i], before[i + 1], after[i + 1], after[i]])
    }
  }
  for (const end of [body[0], body[body.length - 1]]) {
    face(painted, [end[0], end[3], end[4], end[7]])
  }

  const canopy = profile.slice(from, to + 1).map(([x, y]) => {
    const z = half * (y < belt + .11 ? .91 : glassWidth)
    const baseline = Math.min(y, belt)
    return <V[]>[[x, baseline, -half * .918], [x, y, -z], [x, y, z], [x, baseline, half * .918]]
  })
  for (let j = 1; j < canopy.length; j++) {
    const a = canopy[j - 1], b = canopy[j]
    face(j === 1 || j === canopy.length - 1 || !sedan && !van && j === 2 ? glass : painted, [a[1], a[2], b[2], b[1]])
    face(glass, [a[0], a[1], b[1], b[0]])
    face(glass, [a[2], a[3], b[3], b[2]])
    for (const side of [0, 3]) {
      const e = side === 0 ? 1 : 2
      line(painted, a[side], a[e], 2.3)
      line(trim, a[side], b[side], 1.65)
      line(painted, a[e], b[e], 1.9)
    }
  }
  const [roofRear, roofFront] = van ? [-2.40, 1.05] : sedan ? [-.58, .59] : [-1.4, .46]
  for (const side of [-1, 1]) {
    const roofZ = half * glassWidth * side
    const ends = van ? [-1.60, -.45, .49] : [sedan ? .04 : -.38]
    for (const split of ends) {
      line(trim, [split, belt, half * .919 * side], [split - .04, van ? 2.285 : 1.395, roofZ], 2.25)
    }
    line(trim, [roofRear, van ? 2.28 : 1.39, roofZ], [roofFront, van ? 2.28 : 1.40, roofZ], 1.1)
    for (const door of [-.91, -.08, .86]) {
      line(trim, [door, .35, half * side], [door, belt - .025, half * .953 * side], .46)
      box(sedan ? chrome : trim, door - .102, belt - .16, (half + .008) * side, .108, .023, .027)
    }
    box(sedan ? chrome : trim, .02, belt - .28, (half + .011) * side, (hi - lo) * .86, .025, .021)
    box(indicators, .94, belt - .12, (half + .012) * side, .078, .044, .019)
    box(trim, van ? 1.47 : .90, belt + .18, (half + .068) * side, .147, .096, .156)
    box(glass, van ? 1.394 : .824, belt + .18, (half + .068) * side, .006, .076, .127)
    for (const axle of axles) {
      piece(tyreGeometry, rubber, axle, wheel, (half - .077) * side, wheel, wheel, wheel * 1.32)
      piece(capGeometry, trim, axle, wheel, (half + .017) * side, wheel * .78, wheel * .78, wheel)
      piece(capGeometry, chrome, axle, wheel, (half + .032) * side, wheel * .61, wheel * .61, wheel)
    }
  }
  for (const x of [lo, hi]) {
    const front = x === hi
    box(sedan ? chrome : plastic, x, van ? .47 : .39, 0, .18, van ? .21 : .115, width * .94)
    box(plastic, x + (front ? .091 : -.091), van ? .48 : .40, 0, .018, .046, width * .92)
    for (const side of [-1, 1]) {
      box(front ? headlights : brakeLights, x + (front ? .014 : -.016), van ? .86 : .71, half * side * .67, .043, van ? .24 : .134, half * .45)
      box(indicators, x + (front ? .025 : -.027), van ? .80 : .687, half * side * .89, .038, .086, .090)
    }
    box(finish('#eeeece'), x + (front ? .105 : -.105), van ? .57 : .47, 0, .018, .087, .31)
  }
  box(sedan ? chrome : plastic, hi + .014, van ? .90 : .746, 0, .028, van ? .31 : .166, width * .46)
  const grilleBars = van ? 5 : 7
  for (let i = 0; i < grilleBars; i++) {
    box(plastic, hi + .031, (van ? 1.00 : .804) - (van ? .048 : .018) * i, 0, .012, .008, width * .41)
  }
  for (const [material, points] of faces) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.computeVertexNormals()
    group.add(new T.Mesh(geometry, material))
  }
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  for (const object of [...group.children]) {
    if (!(object instanceof T.Mesh) || Array.isArray(object.material)) continue
    object.updateMatrix()
    const baked = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
    baked.deleteAttribute('uv')
    baked.applyMatrix4(object.matrix)
    let meshes = batches.get(object.material)
    if (!meshes) batches.set(object.material, meshes = [])
    meshes.push(baked)
    group.remove(object)
    if (faces.has(object.material) && !object.geometry.getAttribute('uv')) object.geometry.dispose()
  }
  for (const [material, parts] of batches) {
    const merged = mergeGeometries(parts)
    parts.forEach(part => part.dispose())
    if (merged) group.add(new T.Mesh(merged, material))
  }
  const patch = piece(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow, 0, .05, 0, (hi - lo) * 1.22, 1, width * 1.6)
  patch.renderOrder = 1
  return group
}

export function addVehicles(scene: T.Scene) {
  const map = canvasTexture(96, 96, ctx => {
    const fade = ctx.createRadialGradient(48, 48, 10, 48, 48, 47)
    fade.addColorStop(0, '#0d1516b9')
    fade.addColorStop(.63, '#0d15166c')
    fade.addColorStop(1, '#0d151600')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 96, 96)
  })
  const shadow = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  for (const [index,car] of parkedCars.entries()) {
    const model = carModel(car, shadow)
    model.userData.parkingId = index
    scene.add(model)
  }
}
