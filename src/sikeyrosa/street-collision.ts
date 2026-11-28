import { district, isBlocked, type Point } from './district'

export type BarrierKind = 'panels' | 'pickets' | 'wall' | 'hedge'
type Barrier = { a: Point; b: Point; height: number; thickness: number; kind: BarrierKind }
const gates = district.points.filter(point => point.kind === 'gate')
const clearFenceTypes = new Set(['krest', 'bars', 'metal', 'chain_link', 'wire', 'railing'])

export const barriers = district.lines.flatMap(line => {
  const kind: BarrierKind | undefined = line.kind === 'fence'
    ? clearFenceTypes.has(line.fenceType ?? '') ? 'pickets' : 'panels'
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

type Contact = (x: number, z: number, radius: number) => boolean
type Obstacle = { height: number; touches: Contact }
const bucketSize = 12
const bucket = (value: number) => Math.floor(value / bucketSize)

export type Blocked = (x: number, z: number, y?: number, radius?: number) => boolean

export function createStreetCollision() {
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

  for (const { a, b, thickness, height } of barriers) {
    const [x, z] = a, [tx, tz] = b
    box((x + tx) / 2, (z + tz) / 2, Math.hypot(tx - x, tz - z), thickness, height, Math.atan2(z - tz, tx - x))
  }

  const blocked: Blocked = (x, z, y = 0, radius = .29) => {
    if (isBlocked(x, z)) return true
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
