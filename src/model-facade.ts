import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, randomSeed } from './facade'
import type { Balcony, Elevation, Head, Storey } from './elevations'

type Opening = {
  x: number
  y: number
  width: number
  height: number
  head: Head
}
type Window = Opening & { row: Storey; index: number }
type Entrance = Opening & { iron?: boolean; number?: string }

const wallFront = .035
const wallDepth = .42
const glassDepth = -.29
const block = new T.BoxGeometry(1, 1, 1)
let plaster: T.CanvasTexture | undefined

function masonryTexture() {
  plaster ??= canvasTexture(128, 128, ctx => {
    const random = randomSeed(4961)
    ctx.fillStyle = '#fcfbf8'
    ctx.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 2700; i++) {
      ctx.fillStyle = random() > .53 ? '#70675313' : '#fff8e532'
      const size = .5 + random() * 1.5
      ctx.fillRect(random() * 128, random() * 128, size, size)
    }
  })
  plaster.wrapS = plaster.wrapT = T.RepeatWrapping
  return plaster
}

function archRise({ width, height, head }: Opening) {
  if (head === 'rectangle') return 0
  return Math.min(width * (head === 'round' ? .5 : .20), height * .52)
}

function outline(opening: Opening) {
  const { x, y, width, height } = opening
  const half = width / 2
  const rise = archRise(opening)
  const spring = y + height - rise
  const points = [new T.Vector2(x - half, y), new T.Vector2(x + half, y)]
  if (!rise) {
    points.push(new T.Vector2(x + half, spring), new T.Vector2(x - half, spring))
    return points
  }
  for (let i = 0; i <= 16; i++) {
    const theta = Math.PI * i / 16
    points.push(new T.Vector2(x + Math.cos(theta) * half, spring + Math.sin(theta) * rise))
  }
  return points
}

export function modelFacade(width: number, spec: Elevation) {
  const { height, palette } = spec
  const group = new T.Group()
  group.name = 'Реконструкция · Моховая, ' + spec.address
  const masonry = masonryTexture()
  const material = (color: string, roughness = .89, map?: T.Texture) =>
    new T.MeshStandardMaterial({ color, roughness, map })
  const wall = material(palette.wall, .94, masonry)
  const lower = material(palette.lower, .95, masonry)
  const reveal = material(palette.lower)
  reveal.color.multiplyScalar(.63)
  const trim = material(palette.trim)
  const plinth = material(palette.plinth)
  const sash = material(palette.sash, .77)
  const roof = material(palette.roof, .71)
  const iron = material('#363936', .71)
  const doorWood = material('#514032', .87)
  const glass = ['#526060', '#485557', '#5b6966', '#454e49'].map(color => material(color, .38))
  const inside = material('#252822')
  const mortar = material(palette.lower)
  mortar.color.multiplyScalar(.78)
  const upperMortar = material(palette.wall)
  upperMortar.color.multiplyScalar(.83)
  const ornamentRed = material('#963e36')

  const boxes = new Map<T.Material, T.Matrix4[]>()
  const pieces = new Map<T.Material, T.BufferGeometry[]>()
  const rotation = new T.Quaternion()
  const zAxis = new T.Vector3(0, 0, 1)
  const at = (axis: number) => (axis - .5) * width

  function box(finish: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    const matrix = new T.Matrix4().compose(new T.Vector3(x, y, z), rotation.setFromAxisAngle(zAxis, roll), new T.Vector3(w, h, d))
    let batch = boxes.get(finish)
    if (!batch) boxes.set(finish, batch = [])
    batch.push(matrix)
  }

  function addPiece(finish: T.Material, geometry: T.BufferGeometry) {
    let batch = pieces.get(finish)
    if (!batch) pieces.set(finish, batch = [])
    if (geometry.index) {
      batch.push(geometry.toNonIndexed())
      geometry.dispose()
    } else batch.push(geometry)
  }

  function extrude(finish: T.Material, shape: T.Shape, z: number, depth: number) {
    const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
    addPiece(finish, geometry.translate(0, 0, z))
  }

  function raisedShape(finish: T.Material, points: T.Vector2[], z: number, depth: number) {
    extrude(finish, new T.Shape(points), z, depth)
  }

  const entrances: Entrance[] = (spec.doors ?? []).map(door => ({
    x: at(door.axis), y: .025, width: door.width, height: door.height, head: door.head ?? 'rectangle',
    iron: door.iron, number: door.number,
  }))
  const windows: Window[] = []
  for (const row of spec.storeys) {
    for (const [index, axis] of (row.axes ?? spec.axes).entries()) {
      const x = at(axis)
      const clashesWithDoor = entrances.some(door => door.y + door.height > row.sill &&
        Math.abs(x - door.x) < (door.width + row.width) / 2 + .14)
      if (!clashesWithDoor) windows.push({
        x, y: row.sill, width: row.width, height: row.height, head: row.head ?? 'rectangle', row, index,
      })
    }
  }
  const openings: Opening[] = [...windows, ...entrances]

  // Two courses are rendered as stone volumes. Each window and doorway is a cutout through the stone.
  for (const [low, high, finish] of [[0, spec.lowerTop, lower], [spec.lowerTop, height, wall]] as const) {
    const shape = new T.Shape([
      new T.Vector2(-width / 2, low), new T.Vector2(width / 2, low),
      new T.Vector2(width / 2, high), new T.Vector2(-width / 2, high),
    ])
    for (const opening of openings) {
      if (opening.y >= low && opening.y + opening.height <= high) shape.holes.push(new T.Path(outline(opening)))
    }
    const stone = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: wallDepth, bevelEnabled: false }), [finish, reveal])
    stone.position.z = wallFront - wallDepth
    group.add(stone)
  }

  function course(y: number, thickness: number, projection: number, finish: T.Material) {
    const holes = openings.filter(o => o.y < y + thickness / 2 && o.y + o.height > y - thickness / 2)
      .sort((a, b) => a.x - b.x)
    let cursor = -width / 2
    for (const { x, width: openingWidth } of holes) {
      const end = x - openingWidth / 2 - .02
      if (end - cursor > .02) box(finish, (cursor + end) / 2, y, wallFront, end - cursor, thickness, projection * 2)
      cursor = Math.max(cursor, x + openingWidth / 2 + .02)
    }
    if (width / 2 - cursor > .02) box(finish, (cursor + width / 2) / 2, y, wallFront, width / 2 - cursor, thickness, projection * 2)
  }

  course(.29, .58, .068, plinth)
  course(.61, .08, .106, trim)
  if (spec.rustication) {
    for (let y = .82; y < spec.lowerTop - .22; y += spec.rustication) course(y, .026, .009, mortar)
  }
  if (spec.upperRustication) {
    for (let y = spec.lowerTop + .33; y < height - .62; y += spec.upperRustication) course(y, .021, .008, upperMortar)
  }
  for (const y of spec.bands) {
    course(y, .14, .132, trim)
    course(y + .093, .058, .175, trim)
  }
  course(height - .38, .22, .16, trim)
  course(height - .215, .14, .235, trim)
  course(height - .075, .14, .305, roof)
  if (spec.dentils) {
    const count = Math.ceil(width / spec.dentils)
    for (let i = 0; i < count; i++) box(trim, at((i + .5) / count), height - .60, .101, .15, .24, .18)
  }

  function surround(opening: Opening, border: number) {
    const { y, width: w, height: h } = opening
    const outer = { ...opening, y: y - border * .54, width: w + border * 2, height: h + border * 1.5 }
    const surround = new T.Shape(outline(outer))
    surround.holes.push(new T.Path(outline(opening)))
    extrude(trim, surround, wallFront - .015, border * .82 + .025)
  }

  function crown(window: Window) {
    const { x, y, width: w, height: h, row, index } = window
    const top = y + h + (row.casing ?? .1) + .07
    if (!row.crown) return
    const form = row.crown === 'alternating' ? (index % 2 === 0 ? 'triangle' : 'arch') : row.crown
    const wCap = w + .49
    box(trim, x, top, .116, wCap, .072, .24)
    if (form === 'lintel') {
      box(trim, x, top + .079, .143, wCap + .09, .091, .29)
    } else if (form === 'triangle') {
      const points = [new T.Vector2(x - wCap / 2, top), new T.Vector2(x + wCap / 2, top), new T.Vector2(x, top + .34)]
      raisedShape(trim, points, .052, .165)
      const slope = Math.atan2(.34, wCap / 2)
      const slopeWidth = Math.hypot(wCap / 2, .34) + .034
      box(trim, x - wCap / 4, top + .18, .151, slopeWidth, .069, .23, slope)
      box(trim, x + wCap / 4, top + .18, .151, slopeWidth, .069, .23, -slope)
    } else {
      const panel: Opening = { x, y: top - .018, width: wCap, height: .38, head: 'round' }
      const hood = new T.Shape(outline(panel))
      hood.holes.push(new T.Path(outline({ ...panel, y: top + .055, width: wCap - .23, height: .23 })))
      extrude(trim, hood, .063, .157)
    }
  }

  for (const window of windows) {
    const { x, y, width: w, height: h, row, index } = window
    const paint = glass[(index + Math.round(y * 3)) % glass.length]
    const rise = archRise(window)
    const bar = .048
    if (rise) {
      const pane = new T.ShapeGeometry(new T.Shape(outline(window)))
      addPiece(paint, pane.translate(0, 0, glassDepth))
    } else box(paint, x, y + h / 2, glassDepth, w, h, .025)
    for (const side of [-1, 1]) box(sash, x + side * (w / 2 - .044), y + (h - rise) / 2, glassDepth + .04, .073, h - rise, .067)
    box(sash, x, y + .052, glassDepth + .04, w, .075, .065)
    box(sash, x, y + h - rise - .048, glassDepth + .041, w, .079, .067)
    box(sash, x, y + h * .65, glassDepth + .05, w - .05, bar, .063)
    box(sash, x, y + h / 2, glassDepth + .05, bar, h - .1, .063)
    surround(window, row.casing ?? .09)
    box(trim, x, y - .065, .112, w + .24, .118, .35)
    if (row.apron) {
      box(trim, x, y - .275, .068, w + .06, .26, .12)
      for (const f of [-.35, .35]) box(trim, x + f * w, y - .267, .126, .11, .30, .15)
    }
    crown(window)
  }

  for (const entrance of entrances) {
    const { x, y, width: w, height: h, iron: grille, number: address } = entrance
    const leaf = new T.ShapeGeometry(new T.Shape(outline(entrance)))
    addPiece(grille ? inside : doorWood, leaf.translate(0, 0, -.33))
    surround(entrance, w > 2 ? .235 : .136)
    const head = archRise(entrance)
    const spring = y + h - head
    if (grille) {
      box(iron, x, spring * .72, -.192, w, .064, .088)
      box(iron, x, .5, -.192, w, .066, .088)
      for (let offset = -w / 2 + .14; offset < w / 2; offset += .16) {
        const barHeight = spring + head * Math.sqrt(1 - (offset / (w / 2)) ** 2) - .12
        box(iron, x + offset, barHeight / 2 + .03, -.192, .038, barHeight, .065)
      }
    } else {
      box(sash, x, spring * .5, -.25, .075, spring, .09)
      for (const side of [-1, 1]) {
        box(sash, x + side * w * .245, .64, -.276, w * .40, .85, .058)
        box(sash, x + side * w * .245, spring * .585, -.267, w * .40, spring * .26, .063)
      }
    }
    if (head > .1) box(trim, x, y + h + .045, .153, w * .15, .31, .257)
    if (address) {
      const numberMap = canvasTexture(96, 64, ctx => {
        ctx.fillStyle = '#645a4d'
        ctx.font = 'bold 54px Georgia'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(address, 48, 33)
      })
      const inscription = new T.Mesh(new T.PlaneGeometry(.31, .205), new T.MeshStandardMaterial({ map: numberMap, alphaTest: .45 }))
      inscription.position.set(x, y + h + .045, .287)
      group.add(inscription)
    }
    box(plinth, x, .041, .061, w + .31, .069, .32)
  }

  for (const pilaster of spec.pilasters ?? []) {
    const { axis, from, to, width: w, pier } = pilaster
    const x = at(axis)
    box(trim, x, (from + to) / 2, .082, w, to - from, pier ? .26 : .18)
    box(trim, x, from + .12, .129, w + .24, .22, .28)
    box(trim, x, to, .142, w + .25, .22, .31)
    box(trim, x, to - .19, .132, w + .14, .16, .21)
  }

  if (spec.quoins) {
    for (const side of [-1, 1]) {
      let index = 0
      for (let y = .96; y < height - .67; y += .49) {
        const w = index++ % 2 ? .32 : .50
        box(trim, side * (width / 2 - w / 2), y, .065, w, .445, .113)
      }
    }
  }

  function balcony({ axis, sill, width: w, depth = .65, brackets }: Balcony) {
    const x = at(axis)
    box(trim, x, sill - .10, depth / 2, w, .188, depth + .12)
    box(trim, x, sill - .21, depth / 2 - .031, w - .16, .093, depth)
    for (const f of [-.35, .35]) {
      const center = x + f * w
      box(trim, center, sill - .37, .224, .18, .37, .39)
      if (brackets === 'griffins') {
        // The Pel house has paired winged brackets beneath the balconies.
        const wing = [
          new T.Vector2(center - .22, sill - .56), new T.Vector2(center - .28, sill - .34),
          new T.Vector2(center - .35, sill - .14), new T.Vector2(center - .01, sill - .24),
          new T.Vector2(center + .25, sill - .17), new T.Vector2(center + .14, sill - .42),
        ]
        raisedShape(trim, wing, .317, .131)
      }
    }
    box(iron, x, sill + .72, depth, w - .14, .045, .061)
    box(iron, x, sill + .13, depth, w - .14, .04, .052)
    for (let bar = -w / 2 + .10; bar < w / 2 - .06; bar += .17) box(iron, x + bar, sill + .42, depth, .031, .60, .041)
    for (const f of [-1, 1]) {
      box(iron, x + f * (w / 2 - .075), sill + .72, depth / 2, .046, .042, depth)
      box(iron, x + f * (w / 2 - .075), sill + .39, depth / 2, .037, .64, .043)
    }
  }
  for (const entry of spec.balconies ?? []) balcony(entry)

  for (const { axis, y, size, star } of spec.cartouches ?? []) {
    const x = at(axis)
    const shield = new T.Shape([
      new T.Vector2(x - size * .28, y + size * .30), new T.Vector2(x + size * .28, y + size * .30),
      new T.Vector2(x + size * .26, y - size * .19), new T.Vector2(x, y - size * .44),
      new T.Vector2(x - size * .26, y - size * .19),
    ])
    extrude(trim, shield, .04, .13)
    for (const side of [-1, 1]) {
      const flourish = new T.SphereGeometry(.5, 9, 6)
      flourish.scale(size * .22, size * .56, .21)
      addPiece(trim, flourish.translate(x + side * size * .34, y - .055, .063))
    }
    if (star) {
      const points = Array.from({ length: 10 }, (_, i) => {
        const angle = Math.PI / 2 + i * Math.PI / 5
        const radius = size * (i % 2 ? .11 : .233)
        return new T.Vector2(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
      })
      raisedShape(ornamentRed, points, .168, .036)
    } else {
      box(plinth, x, y + size * .19, .183, size * .48, .039, .035)
      box(plinth, x, y - size * .027, .180, .033, size * .43, .035)
    }
  }

  if (spec.cupola) {
    const dome: Opening = { x: 0, y: height - .04, width: 6.4, height: 2.91, head: 'round' }
    const body = new T.Shape(outline(dome))
    for (const x of [-1.49, 0, 1.49]) {
      const light = new T.Path()
      light.absellipse(x, height + 1.03, .38, .33, 0, Math.PI * 2, false, 0)
      body.holes.push(light)
      const frame = new T.Shape()
      frame.absellipse(x, height + 1.03, .465, .402, 0, Math.PI * 2, false, 0)
      frame.holes.push(light)
      extrude(trim, frame, -.39, .15)
      box(glass[2], x, height + 1.03, -.60, .79, .69, .035)
    }
    extrude(roof, body, -2.55, 2.25)
    box(trim, 0, height + .11, -.41, 6.48, .22, .47)
    box(iron, 0, height + 3.04, -.80, .047, .57, .047)
  }

  for (const [finish, matrices] of boxes) {
    const mesh = new T.InstancedMesh(block, finish, matrices.length)
    for (const [index, matrix] of matrices.entries()) mesh.setMatrixAt(index, matrix)
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  for (const [finish, geometries] of pieces) {
    const merged = mergeGeometries(geometries)
    for (const geometry of geometries) geometry.dispose()
    if (merged) group.add(new T.Mesh(merged, finish))
  }

  return group
}
