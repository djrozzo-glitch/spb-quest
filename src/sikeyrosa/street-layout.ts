import { district, isBlocked, type Line, type MapPoint, type Point } from './district'
import type { Blocked } from './street-collision'

export const zebraWidth = 3.25
type Segment = { a: Point; b: Point; tx: number; tz: number; length: number }
type Road = Segment & { half: number; line: Line }
type Anchor = { at: Point; yaw: number; kind: 'pedestrian' | 'vehicle' | 'sign'; crossing?: string }
type Zebra = { at: Point; yaw: number }
const roadLines = district.lines.filter(line => line.kind === 'road')

function segments(points: readonly Point[]): Segment[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    return length < .04 ? [] : [{ a, b, tx: dx / length, tz: dz / length, length }]
  })
}

const roads: Road[] = roadLines.flatMap(line =>
  segments(line.points).map(segment => ({ ...segment, line, half: (line.width ?? 4.4) / 2 })))
const mainRoads = roads.filter(road => road.line.name || road.half >= 3)
const footways = district.lines.filter(line => ['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(line.kind))
const paths = footways.flatMap(line => segments(line.points))

function project([x, z]: Point, span: Segment) {
  const offset = (x - span.a[0]) * span.tx + (z - span.a[1]) * span.tz
  const along = Math.max(0, Math.min(span.length, offset))
  const at: Point = [span.a[0] + span.tx * along, span.a[1] + span.tz * along]
  return { at, distance: Math.hypot(x - at[0], z - at[1]) }
}

function within(at: Point, spans: readonly Segment[], radius: number) {
  return spans.some(span => project(at, span).distance < radius)
}

export function roadClearance(at: Point, margin = 0) {
  return !roads.some(road => project(at, road).distance < road.half + margin)
}
export const pathClearance = (at: Point, margin: number) => !within(at, paths, margin)

function nearestRoad(at: Point, roadsToSearch: readonly Road[]) {
  let nearest: { road: Road; at: Point; distance: number } | undefined
  for (const road of roadsToSearch) {
    const projection = project(at, road)
    if (!nearest || projection.distance < nearest.distance) nearest = { road, ...projection }
  }
  return nearest
}

export const isMainRoad = (line: Line) => Boolean(line.name || (line.width ?? 4.4) >= 5.2)

function surfaceContains([x, z]: Point, { a, tx, tz, length, half }: Road) {
  const dx = x - a[0], dz = z - a[1]
  const along = dx * tx + dz * tz
  return along >= -.025 && along <= length + .025 && Math.abs(dx * -tz + dz * tx) <= half
}
const onAsphalt = (at: Point) => roads.some(road => surfaceContains(at, road))

// Partition a convex paving strip by the four edges of each asphalt strip.
export function outsideRoads(polygon: Point[], mainOnly = false) {
  const xmin = Math.min(...polygon.map(p => p[0])), xmax = Math.max(...polygon.map(p => p[0]))
  const zmin = Math.min(...polygon.map(p => p[1])), zmax = Math.max(...polygon.map(p => p[1]))
  let pieces = [polygon]
  for (const { a, b, tx, tz, length, half, line } of roads) {
    if (mainOnly && !isMainRoad(line)) continue
    if (Math.max(a[0], b[0])+half < xmin || Math.min(a[0], b[0])-half > xmax ||
      Math.max(a[1], b[1])+half < zmin || Math.min(a[1], b[1])-half > zmax) continue
    const distances = [
      ([x,z]: Point) => (x-a[0])*tx+(z-a[1])*tz,
      ([x,z]: Point) => length-(x-a[0])*tx-(z-a[1])*tz,
      ([x,z]: Point) => half+(x-a[0])*-tz+(z-a[1])*tx,
      ([x,z]: Point) => half-(x-a[0])*-tz-(z-a[1])*tx,
    ]
    pieces = pieces.flatMap(piece => {
      if (distances.some(distance => piece.every(point => distance(point) <= .00001))) return [piece]
      let inside = piece
      const outside: Point[][] = []
      for (const distance of distances) {
        const keep: Point[] = [], cut: Point[] = []
        for (const [index, point] of inside.entries()) {
          const prev = inside[(index+inside.length-1)%inside.length]
          const a = distance(prev), b = distance(point)
          if ((a < 0) !== (b < 0)) {
            const t = a/(a-b)
            const contact: Point = [prev[0]+(point[0]-prev[0])*t, prev[1]+(point[1]-prev[1])*t]
            keep.push(contact)
            cut.push(contact)
          }
          if (b < 0) cut.push(point)
          else keep.push(point)
        }
        if (cut.length >= 3) outside.push(cut)
        if (keep.length < 3) break
        inside = keep
      }
      return outside
    })
    if (!pieces.length) break
  }
  return pieces
}

const mappedCrossings = district.lines.filter(line => line.kind === 'crossing')
const mappedSpans = mappedCrossings.flatMap(line => segments(line.points))
const nodeCrossings: Line[] = district.points.flatMap(point => {
  if (point.kind !== 'crossing' || within(point.at, mappedSpans, 3)) return []
  const nearest = nearestRoad(point.at, roads)
  if (!nearest || nearest.distance > 1.4) return []
  const { at: [x, z], road: { tx, tz, half } } = nearest
  const reach = half + .8
  return [{ id: point.id, kind: 'crossing', points: [[x - tz * reach, z + tx * reach], [x + tz * reach, z - tx * reach]] }]
})

// The junction west of the school stops joins both carriageways in the map,
// but the footpath only reaches its north side. Give it a complete in-game crossing.
export const schoolWestCrossing: Line = {
  id: 'game/school-west', kind: 'crossing', points: [[843.6, -101.6], [844.8, -66.9]],
}
function junctionCrossings(known: Line[]) {
  const junctions = new Map<string, { at: Point; legs: { dx: number; dz: number; road: Road }[] }>()
  for (const road of roads) for (const end of [0,1]) {
    const at = end ? road.b : road.a, key = at.join(',')
    const node = junctions.get(key) ?? { at, legs: [] }
    const dx = road.tx * (end ? -1 : 1), dz = road.tz * (end ? -1 : 1)
    if (!node.legs.some(leg => dx*leg.dx+dz*leg.dz > .96)) node.legs.push({ dx, dz, road })
    junctions.set(key, node)
  }
  const spans = known.flatMap(line => segments(line.points))
  const generated: Line[] = []
  for (const { at, legs } of junctions.values()) {
    const main = legs.some(({ road }) => isMainRoad(road.line))
    if (legs.length < 3 || (!main && legs.filter(({ road }) => road.length >= 7).length < 3)) continue
    for (const { dx, dz, road } of legs) {
      if (road.length < 2.8) continue
      const setback = Math.max(...legs.filter(leg => Math.abs(leg.dx*dx+leg.dz*dz)<.82).map(leg=>leg.road.half), 2)
      const reach = Math.min(road.length-.24, setback+2.7)
      const x = at[0]+dx*reach, z = at[1]+dz*reach
      if (within([x,z],spans,6.8)) continue
      const edge = (side: number) => {
        let last = 0
        for (let d=0; d<18; d+=.25) {
          if (onAsphalt([x-dz*d*side,z+dx*d*side])) last=d
          else if (d-last>1.3) break
        }
        return last
      }
      const left = edge(-1), right = edge(1)
      if (left < 1.15 || right < 1.15 || left+right > 28) continue
      const points: Point[] = [[x+dz*(left+2.0),z-dx*(left+2.0)], [x-dz*(right+2.0),z+dx*(right+2.0)]]
      if (points.some(point => isBlocked(...point))) continue
      if (!main && !points.some(point => within(point, paths, 5.2))) continue
      const line = { id: 'game/junction-'+generated.length, kind: 'crossing', points }
      generated.push(line)
      spans.push(...segments(points))
    }
  }
  return generated
}

const knownCrossings = [...mappedCrossings, ...nodeCrossings, schoolWestCrossing]
export const crossings = [...knownCrossings, ...junctionCrossings(knownCrossings)]
const crossingSpans = crossings.map(line => ({ line, spans: segments(line.points) }))
const zebraSegments = crossingSpans.flatMap(({ spans }) => spans)
export const zebraClearance = (at: Point, margin = 0) => !within(at, zebraSegments, zebraWidth / 2 + margin)

export const zebraMarkings = crossingSpans.flatMap(({ line, spans }) => {
  const stripes: Zebra[] = []
  let step = .32
  for (const { a, tx, tz, length } of spans) {
    for (; step < length; step += .72) {
      const at: Point = [a[0] + tx * step, a[1] + tz * step]
      if (onAsphalt(at)) stripes.push({ at, yaw: Math.atan2(-tz, tx) })
    }
    step -= length
  }
  return stripes.length ? [{ line, stripes }] : []
})

export function crossingWalkway(line: Line): Point[] {
  const end = (base: Point, next: Point) => {
    const length = Math.hypot(base[0]-next[0],base[1]-next[1])
    if (length < .1) return base
    const ux=(base[0]-next[0])/length, uz=(base[1]-next[1])/length
    let best = 7.5, match = base
    for (const path of paths) {
      const probe: Point = [base[0]+ux*3,base[1]+uz*3]
      const { at } = project(probe,path)
      const dx=at[0]-base[0],dz=at[1]-base[1]
      const along=dx*ux+dz*uz, lateral=Math.abs(dx*uz-dz*ux)
      const cost=Math.hypot(dx,dz)+lateral*1.25
      if (along < -.35 || lateral > 2.45 || cost >= best || onAsphalt(at)) continue
      if ([.3,.55,.8].some(t=>isBlocked(base[0]+dx*t,base[1]+dz*t))) continue
      match=at
      best=cost
    }
    return match
  }
  const points=line.points
  return [end(points[0],points[1]), ...points, end(points.at(-1)!,points.at(-2)!)]
}

export function placeTrafficSignals(blocked: Blocked) {
  const placed: Anchor[] = []
  function add(at: Point, yaw: number, kind: Anchor['kind'], crossing?: string) {
    if (!roadClearance(at, .34) || !zebraClearance(at, .34) || !pathClearance(at, .48)) return false
    if (blocked(...at, 0, .24) || placed.some(p => Math.hypot(at[0] - p.at[0], at[1] - p.at[1]) < 1.35)) return false
    placed.push({ at, yaw, kind, crossing })
    return true
  }
  const regulated = new Set<Line>()
  const vehicle: MapPoint[] = []
  for (const signal of district.points.filter(point => point.kind === 'traffic_signals')) {
    let source: Line | undefined, min = 5.2
    for (const { line, spans } of crossingSpans) for (const span of spans) {
      const distance = project(signal.at, span).distance
      if (distance < min) { source = line; min = distance }
    }
    if (source) regulated.add(source)
    else vehicle.push(signal)
  }
  for (const { line, stripes } of zebraMarkings) {
    const controlled = regulated.has(line)
    const prominent = stripes.some(({ at }) => mainRoads.some(road => project(at, road).distance < .5))
    if (!controlled && !prominent) continue
    const [first, last] = [stripes[0], stripes.at(-1)!]
    const dx = last.at[0] - first.at[0], dz = last.at[1] - first.at[1]
    const length = Math.hypot(dx, dz)
    if (length < .5) continue
    for (const [base, end] of [[first.at, -1], [last.at, 1]] as const) {
      const forwardX = -end * dx / length, forwardZ = -end * dz / length
      const sideX = forwardZ, sideZ = -forwardX
      const across = Math.atan2(forwardX, forwardZ), approach = Math.atan2(sideX, sideZ)
      const offsets = [.65, 1.25, 2, 2.8, 3.8, 5, 6]
      const roadside = (sides: number[], yaw: number, kind: Anchor['kind']) => offsets.some(back =>
        sides.some(side => add([base[0] - forwardX * back + sideX * side, base[1] - forwardZ * back + sideZ * side],
          yaw, kind, line.id)))
      if (controlled) {
        roadside([-2.05, 2.05, -2.7, 2.7, -3.4, 3.4], across, 'pedestrian')
        roadside([3.35, 4.5, 5.6, 6.7], approach, 'vehicle')
      } else {
        roadside([2.25, 3.1, 4.25, 5.4], approach, 'sign')
      }
    }
  }
  for (const signal of vehicle) {
    const projection = nearestRoad(signal.at, roads)
    if (!projection) continue
    const { road, at } = projection, { tx, tz, half } = road
    const side = (signal.at[0] - at[0]) * -tz + (signal.at[1] - at[1]) * tx < 0 ? -1 : 1
    const yaw = Math.atan2(-tx * side, -tz * side)
    if (add(signal.at, yaw, 'vehicle')) continue
    for (const distance of [.64, 1.15, 2, 3.4, 5]) {
      if ([0, -2, 2, -4, 4, -7, 7].some(along =>
        add([at[0] - tz * side * (half + distance) + tx * along,
          at[1] + tx * side * (half + distance) + tz * along], yaw, 'vehicle'))) break
    }
  }
  return placed
}

export type StopPlacement = { at: Point; yaw: number; name: string; shelter: boolean; length: number }
export function placeStops(blocked: Blocked) {
  const used: StopPlacement[] = []
  const stops = district.points.filter(point => point.kind === 'stop' || point.kind === 'shelter')
  for (const stop of stops) {
    const primary = nearestRoad(stop.at, mainRoads)
    const nearest = primary && primary.distance < 18 ? primary : nearestRoad(stop.at, roads)
    if (!nearest || nearest.distance > 40) continue
    const { at, road: { tx, tz, half } } = nearest
    const side = (stop.at[0] - at[0]) * -tz + (stop.at[1] - at[1]) * tx < 0 ? -1 : 1
    const nx = -tz * side, nz = tx * side
    const yaw = Math.atan2(-nx, -nz)
    const name = stop.name ?? 'Остановка'
    const wantsShelter = stop.kind === 'shelter' || Boolean(stop.name?.includes('Сикейроса'))
    const fits = (x: number, z: number, length: number, shelter: boolean) => {
      if (used.some(other => Math.hypot(x - other.at[0], z - other.at[1]) < (length + other.length) / 2 + .75)) return false
      const longitudinal = shelter ? [-length / 2, -length / 4, 0, length / 4, length / 2] : [0]
      return longitudinal.every(along => (shelter ? [-.94, 0, .94] : [0]).every(across => {
        const sample: Point = [x + tx * along + nx * across, z + tz * along + nz * across]
        return roadClearance(sample, .30) && zebraClearance(sample, .60) && pathClearance(sample, shelter ? .82 : .48)
          && !blocked(...sample, 0, .18)
      }))
    }
    function tryPlace(shelter: boolean, length: number) {
      for (const along of [0, -2.55, 2.55, -5.2, 5.2, -8, 8, -11, 11]) for (const back of shelter ? [4, 5.1, 6.2, 7.4, 8.6, 10.1] : [.88, 1.45, 2.4, 3.4, 5.5]) {
        const x = at[0] + tx * along + nx * (half + back), z = at[1] + tz * along + nz * (half + back)
        if (!fits(x, z, length, shelter)) continue
        used.push({ at: [x, z], yaw, name, shelter, length })
        return true
      }
      return false
    }
    if (wantsShelter && (tryPlace(true, 4.6) || tryPlace(true, 3.45))) continue
    tryPlace(false, .7)
  }
  return used
}
