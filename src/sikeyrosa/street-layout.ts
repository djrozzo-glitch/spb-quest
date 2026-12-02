import { district, type Line, type MapPoint, type Point } from './district'
import type { Blocked } from './street-collision'

export const zebraWidth = 2.7
type Segment = { a: Point; b: Point; tx: number; tz: number; length: number }
type Road = Segment & { half: number; line: Line }
type Anchor = { at: Point; yaw: number; pedestrian: boolean }
const roadLines = district.lines.filter(line => line.kind === 'road')
export const crossings = district.lines.filter(line => line.kind === 'crossing')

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
const zebraSegments = crossings.flatMap(line => segments(line.points))
const paths = district.lines.filter(line => ['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(line.kind))
  .flatMap(line => segments(line.points))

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
export const zebraClearance = (at: Point, margin = 0) => !within(at, zebraSegments, zebraWidth / 2 + margin)
export const pathClearance = (at: Point, margin: number) => !within(at, paths, margin)

function nearestRoad(at: Point, roadsToSearch: readonly Road[]) {
  let nearest: { road: Road; at: Point; distance: number } | undefined
  for (const road of roadsToSearch) {
    const projection = project(at, road)
    if (!nearest || projection.distance < nearest.distance) nearest = { road, ...projection }
  }
  return nearest
}

export function placeTrafficSignals(blocked: Blocked) {
  const placed: Anchor[] = []
  function add(at: Point, yaw: number, pedestrian: boolean) {
    if (!roadClearance(at, .34) || !zebraClearance(at, .32) || !pathClearance(at, .48)) return false
    if (blocked(...at, 0, .24) || placed.some(p => Math.hypot(at[0] - p.at[0], at[1] - p.at[1]) < 1.55)) return false
    placed.push({ at, yaw, pedestrian })
    return true
  }
  const regulated = new Set<Line>()
  const vehicle: MapPoint[] = []
  for (const signal of district.points.filter(point => point.kind === 'traffic_signals')) {
    let source: Line | undefined, min = 5.2
    for (const crossing of crossings) for (const span of segments(crossing.points)) {
      const distance = project(signal.at, span).distance
      if (distance < min) { source = crossing; min = distance }
    }
    if (source) regulated.add(source)
    else vehicle.push(signal)
  }
  for (const line of regulated) {
    const spans = segments(line.points)
    if (!spans.length) continue
    const first = spans[0], last = spans[spans.length - 1]
    for (const [span, end] of [[first, -1], [last, 1]] as const) {
      const base = end < 0 ? span.a : span.b
      const forwardX = -end * span.tx, forwardZ = -end * span.tz
      const yaw = Math.atan2(forwardX, forwardZ)
      const offsets = [0, .65, 1.25, 2, 3.2, 4.6, 6]
      offsets.some(along => [1.85, -1.85, 2.65, -2.65, 3.45, -3.45].some(side =>
        add([base[0] - forwardX * along - forwardZ * side, base[1] - forwardZ * along + forwardX * side], yaw, true)))
    }
  }
  for (const signal of vehicle) {
    const projection = nearestRoad(signal.at, roads)
    if (!projection) continue
    const { road, at } = projection, { tx, tz, half } = road
    const side = (signal.at[0] - at[0]) * -tz + (signal.at[1] - at[1]) * tx < 0 ? -1 : 1
    const yaw = Math.atan2(-tx * side, -tz * side)
    if (add(signal.at, yaw, false)) continue
    for (const distance of [.64, 1.15, 2, 3.4, 5]) {
      if ([0, -2, 2, -4, 4, -7, 7].some(along =>
        add([at[0] - tz * side * (half + distance) + tx * along,
          at[1] + tx * side * (half + distance) + tz * along], yaw, false))) break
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
