import type { Point } from './district'

export type CarType = '2107' | '2109' | '3221'
type CarShape = {
  width: number; wheel: number; axles: Point; belt: number; glassWidth: number
  profile: readonly Point[]; cabin: readonly [number, number]
}
export const carShapes: Record<CarType, CarShape> = {
  '2107': {
    width: 1.62, wheel: .291, axles: [-1.22, 1.20], belt: .885, glassWidth: .83,
    profile: [[-2.07, .79], [-1.90, .87], [-1.03, .91], [-.58, 1.435], [.59, 1.435], [1.05, .92], [1.91, .88], [2.07, .80]],
    cabin: [2, 5],
  },
  '2109': {
    width: 1.65, wheel: .288, axles: [-1.25, 1.21], belt: .87, glassWidth: .86,
    profile: [[-2.01, .80], [-1.78, .99], [-1.40, 1.37], [.46, 1.40], [1.02, .86], [1.94, .80], [2.01, .74]],
    cabin: [0, 4],
  },
  '3221': {
    width: 2.08, wheel: .36, axles: [-1.51, 1.39], belt: 1.18, glassWidth: .86,
    profile: [[-2.73, 1.08], [-2.57, 2.21], [-2.39, 2.29], [1.03, 2.29], [1.44, 2.05], [1.91, 1.23], [2.53, 1.07], [2.69, .95]],
    cabin: [0, 5],
  },
}

export type ParkedCar = { x: number; z: number; yaw: number; type: CarType; color: string }
const colors = ['#7b3b32', '#466051', '#c1b7a4', '#344957', '#b99a65', '#4f666b', '#8b8070']
export const parkedCars: readonly ParkedCar[] = [
  { x: 73, z: -328, yaw: 1.21, type: '3221', color: '#cfaa52' },
  ...colors.map((color, i): ParkedCar => ({ x: 552 + i * 5, z: -102.5 - i * .45, yaw: i % 3 === 1 ? 1.50 : -1.64, type: i % 3 === 1 ? '2109' : '2107', color })),
]

export function carLocal(car: ParkedCar, x: number, z: number): Point {
  const dx = x - car.x, dz = z - car.z
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
  return [dx * c - dz * s, dx * s + dz * c]
}

export function carSurface(car: ParkedCar, x: number, z: number, margin = 0): number {
  const shape = carShapes[car.type]
  const [u, v] = carLocal(car, x, z)
  const { profile } = shape
  if (Math.abs(v) > shape.width / 2 + margin || u < profile[0][0] - margin || u > profile[profile.length - 1][0] + margin) return 0
  for (let i = 1; i < profile.length; i++) {
    const [x0, y0] = profile[i - 1], [x1, y1] = profile[i]
    if (u <= x1) {
      const height = y0 + (y1 - y0) * Math.max(0, (u - x0) / (x1 - x0))
      const roofWidth = shape.width * shape.glassWidth / 2
      if (Math.abs(v) > roofWidth + margin) return Math.min(height, shape.belt)
      return height
    }
  }
  return profile[profile.length - 1][1]
}

export function vehicleHeight(x: number, z: number) {
  for (const car of parkedCars) {
    if (Math.abs(x - car.x) > 3 || Math.abs(z - car.z) > 3) continue
    const height = carSurface(car, x, z)
    if (height) return height
  }
  return 0
}
