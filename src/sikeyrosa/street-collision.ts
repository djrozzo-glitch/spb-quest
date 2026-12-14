import { carSurface, parkedCars } from './vehicles'
import { buildingPassages, district, inArea, isBlocked, type Point } from './district'
import { atFraction, partitionWall, wallOpenings } from './building-passages'
import { pathClearance, roadClearance, zebraClearance } from './street-layout'

export type BarrierKind = 'ornate' | 'cross' | 'low' | 'wall' | 'hedge'
type Barrier = { a: Point; b: Point; height: number; thickness: number; kind: BarrierKind }
const gates = district.points.filter(point => point.kind === 'gate')

const mappedBarriers = district.lines.flatMap(line => {
  const kind: BarrierKind | undefined = line.kind === 'fence'
    ? line.height !== undefined && line.height <= .65 ? 'low' : line.fenceType === 'krest' ? 'cross' : 'ornate'
    : line.kind === 'hedge' ? 'hedge'
    : line.kind === 'wall' || line.kind === 'retaining_wall' ? 'wall' : undefined
  if (!kind) return []
  const height = line.height ?? (line.kind === 'retaining_wall' ? .78 : kind === 'wall' ? 1.15 : kind === 'hedge' ? .98 : 1.26)
  const thickness = kind === 'hedge' ? .50 : kind === 'wall' ? .33 : .10
  const parts: Barrier[] = []
  for (let i = 1; i < line.points.length; i++) {
    const [x, z] = line.points[i - 1], [tx, tz] = line.points[i]
    const length = Math.hypot(tx - x, tz - z)
    if (length < .13) continue
    const dx = (tx - x) / length, dz = (tz - z) / length
    const openings: [number, number][] = []
    for (const gate of gates) {
      const gx = gate.at[0] - x, gz = gate.at[1] - z
      if (Math.abs(gx * dz - gz * dx) > .40) continue
      const along = gx * dx + gz * dz
      const half = (gate.width ?? 2.4) / 2
      if (along < -half || along > length + half) continue
      openings.push([Math.max(0, along - half), Math.min(length, along + half)])
    }
    openings.sort((a, b) => a[0] - b[0])
    const point = (u: number): Point => [x + dx * u, z + dz * u]
    let start = 0
    for (const [left, right] of [...openings, [length, length]]) {
      if (left - start > .13) parts.push({ a: point(start), b: point(left), height, thickness, kind })
      start = Math.max(start, right)
    }
  }
  return parts
})

const lawnFronts = new Set(['way/23268793', 'way/23156958', 'way/23268767'])
const frontageRailing: Barrier[] = []
for (const building of district.buildings.filter(item => lawnFronts.has(item.id))) {
  const ring = building.rings[0]
  for (let i = 1; i < ring.length; i++) {
    const [x,z] = ring[i - 1], [bx,bz] = ring[i]
    const length = Math.hypot(bx-x,bz-z)
    if (length < 11) continue
    const tx = (bx-x)/length, tz = (bz-z)/length
    const nx = -tz, nz = tx
    const outside = inArea([(x+bx)/2 + nx * .35, (z+bz)/2 + nz * .35], building.rings) ? -1 : 1
    if (nz * outside > -.64) continue
    const at = (u: number): Point => [x + tx * u + nx * outside * 3.8, z + tz * u + nz * outside * 3.8]
    const clear = (point: Point) => pathClearance(point, 1.18) && roadClearance(point, 1.1) &&
      zebraClearance(point, .62) && !isBlocked(...point) && !gates.some(g => Math.hypot(g.at[0]-point[0],g.at[1]-point[1]) < 1.4)
    const entries = length > 19 ? [length*.50] : []
    let start: number | undefined
    for (let u=.5; u < length; u+=.4) {
      if (u + .9 < length && entries.every(entry => Math.abs(u-entry)>1.21) && clear(at(u))) {
        start ??= u
      } else if (start !== undefined) {
        if (u-.4-start > 2.25) frontageRailing.push({ a:at(start), b:at(u-.4), height:.47, thickness:.06, kind:'low' })
        start = undefined
      }
    }
  }
}
const underpasses = [...buildingPassages.values()].flat()
export const barriers = [...mappedBarriers,...frontageRailing].flatMap(barrier =>
  partitionWall(wallOpenings(barrier.a,barrier.b,underpasses)).filter(piece=>!piece.open)
    .map(({start,end})=>({...barrier,a:atFraction(barrier.a,barrier.b,start),b:atFraction(barrier.a,barrier.b,end)})))

const wallFaces = [...barriers.filter(b => b.kind === 'wall' && b.height > 1.12),
  ...district.buildings.filter(building => building.kind !== 'roof' && building.kind !== 'canopy').flatMap(building =>
    building.rings.flatMap(ring => ring.slice(1).flatMap((b,i) => {
      const a=ring[i]
      return partitionWall(wallOpenings(a,b,buildingPassages.get(building.id)??[])).filter(piece=>!piece.open)
        .map(({start,end})=>({a:atFraction(a,b,start),b:atFraction(a,b,end),height:building.height??(building.levels??3)*2.8,thickness:0}))
    })))]
  .map(({ a: [x, z], b: [tx, tz], height, thickness }) => {
    const dx = tx - x, dz = tz - z
    return { x, z, dx, dz, height, thickness, length2: dx * dx + dz * dz }
  })

export function wallContact(x: number, z: number, y: number, forwardX: number, forwardZ: number, reach: number): Point | undefined {
  let best = reach
  let normal: Point | undefined
  for (const wall of wallFaces) {
    if (y + .55 > wall.height || !wall.length2) continue
    const dx = x - wall.x, dz = z - wall.z
    if (dx < Math.min(0, wall.dx) - 1 || dx > Math.max(0, wall.dx) + 1 ||
        dz < Math.min(0, wall.dz) - 1 || dz > Math.max(0, wall.dz) + 1) continue
    const t = Math.max(0, Math.min(1, (dx * wall.dx + dz * wall.dz) / wall.length2))
    const ox = dx - t * wall.dx, oz = dz - t * wall.dz
    const distance = Math.hypot(ox, oz)
    const gap = distance - wall.thickness / 2
    if (gap > best || distance < .01 || (ox * forwardX + oz * forwardZ) / distance > -.38) continue
    best = gap
    normal = [ox / distance, oz / distance]
  }
  return normal
}

type Contact = (x: number, z: number, radius: number) => boolean
type Obstacle = { height: number; touches: Contact }
const bucketSize = 12
const bucket = (value: number) => Math.floor(value / bucketSize)

export type Blocked = (x: number, z: number, y?: number, radius?: number) => boolean

export function createStreetCollision(includeMap = true) {
  const grid = new Map<string, Obstacle[]>()

  function add(minX: number, minZ: number, maxX: number, maxZ: number, obstacle: Obstacle) {
    for (let x = bucket(minX); x <= bucket(maxX); x++) {
      for (let z = bucket(minZ); z <= bucket(maxZ); z++) {
        const key = x + ',' + z
        let batch = grid.get(key)
        if (!batch) grid.set(key, batch = [])
        batch.push(obstacle)
      }
    }
  }

  function circle(x: number, z: number, radius: number, height: number) {
    add(x - radius, z - radius, x + radius, z + radius, {
      height, touches: (px, pz, extra) => (px - x) ** 2 + (pz - z) ** 2 < (radius + extra) ** 2,
    })
  }

  function box(x: number, z: number, width: number, depth: number, height: number, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const u = width / 2, v = depth / 2
    const ex = Math.abs(c * u) + Math.abs(s * v), ez = Math.abs(s * u) + Math.abs(c * v)
    add(x - ex, z - ez, x + ex, z + ez, {
      height, touches(px, pz, radius) {
        const dx = px - x, dz = pz - z
        const overX = Math.max(0, Math.abs(dx * c - dz * s) - u)
        const overZ = Math.max(0, Math.abs(dx * s + dz * c) - v)
        return overX ** 2 + overZ ** 2 < radius ** 2
      },
    })
  }

  if (includeMap) for (const { a, b, thickness, height } of barriers) {
    const [x, z] = a, [tx, tz] = b
    box((x + tx) / 2, (z + tz) / 2, Math.hypot(tx - x, tz - z), thickness, height, Math.atan2(z - tz, tx - x))
  }

  const blocked: Blocked = (x, z, y = 0, radius = .29) => {
    if (includeMap && isBlocked(x, z, y, radius)) return true
    if (includeMap && y < 2.31) for (const car of parkedCars) {
      if (Math.abs(x - car.x) > 3 || Math.abs(z - car.z) > 3) continue
      if (y + .017 < carSurface(car, x, z, radius)) return true
    }
    for (let ix = bucket(x - radius); ix <= bucket(x + radius); ix++) {
      for (let iz = bucket(z - radius); iz <= bucket(z + radius); iz++) {
        const batch = grid.get(ix + ',' + iz)
        if (batch?.some(obstacle => y < obstacle.height && obstacle.touches(x, z, radius))) return true
      }
    }
    return false
  }

  return { blocked, box, circle }
}

export const mappedCollision = createStreetCollision().blocked
