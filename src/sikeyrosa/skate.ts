import { isBlocked, type Point } from './district'

export type Bank = { x: number; z: number; width: number; profile: readonly Point[] }
export type Rail = { x: number; z: number; length: number; height: number }
export type Spot = {
  name: string; at: Point; area: readonly [number, number, number, number]; banks: Bank[]; rails: Rail[]
}

export const skateSpots: readonly Spot[] = [
  {
    name: 'Площадка у Есенина', at: [552, -94],
    area: [547, -98, 588.4, -85.5],
    banks: [
      { x: 564, z: -94, width: 3.2, profile: [[0, 0], [1.4, .14], [3.35, .75], [5.9, 0]] },
      { x: 578, z: -90.3, width: 3.05, profile: [[0, 0], [2.3, .53], [4.75, .53], [7, 0]] },
    ],
    rails: [{ x: 568, z: -89.9, length: 6.6, height: .42 }],
  },
  {
    name: 'Площадка у школы', at: [868, -57.3],
    area: [861, -62, 882.8, -50.8],
    banks: [{ x: 874, z: -57.3, width: 3.4, profile: [[0, 0], [2.3, .62], [5.2, 0]] }],
    rails: [{ x: 876, z: -53.2, length: 6.5, height: .35 }],
  },
  {
    name: 'Площадка перед Художников', at: [1091, -101.6],
    area: [1085, -107, 1122, -96.9],
    banks: [
      { x: 1100, z: -101.6, width: 3.6, profile: [[0, 0], [1.5, .18], [3.1, .80], [5.5, 0]] },
      { x: 1112, z: -102.2, width: 3.1, profile: [[0, 0], [1.9, .42], [3.9, .42], [5.8, 0]] },
    ],
    rails: [{ x: 1103, z: -98.7, length: 7.15, height: .46 }],
  },
]

const banks = skateSpots.flatMap(spot => spot.banks)
const rails = skateSpots.flatMap(spot => spot.rails)

export function rideHeight(x: number, z: number) {
  for (const bank of banks) {
    const u = x - bank.x
    if (u < 0 || u > bank.profile[bank.profile.length - 1][0] || Math.abs(z - bank.z) > bank.width / 2) continue
    for (let i = 1; i < bank.profile.length; i++) {
      const [a, low] = bank.profile[i - 1], [b, high] = bank.profile[i]
      if (u <= b) return low + (high - low) * (u - a) / (b - a)
    }
  }
  return 0
}

export type Trick = 'Олли' | 'Кикфлип' | 'Грайнд' | 'Сальто'
export type Skate = {
  x: number; z: number; yaw: number; y: number; speed: number; vertical: number
  air: boolean; airTime: number; slope: number; steer: number; push: number
  trick: Trick | null; rail: Rail | null; grindDistance: number
  score: number; last: { label: Trick; points: number; id: number } | null
}
export type SkateInput = { push: boolean; brake: boolean; steer: number; action?: 'jump' | 'flip' | 'backflip' }

export function startSkate(spot = 0): Skate {
  const [x, z] = skateSpots[spot].at
  return { x, z, yaw: -Math.PI / 2, y: 0, speed: 0, vertical: 0, air: false, airTime: 0, slope: 0, steer: 0,
    push: 0, trick: null, rail: null, grindDistance: 0, score: 0, last: null }
}

function award(board: Skate, label: Trick, points: number) {
  board.score += points
  board.last = { label, points, id: (board.last?.id ?? 0) + 1 }
}

function leaveRail(board: Skate, up: number) {
  if (board.grindDistance > .30) award(board, 'Грайнд', 30 + Math.round(board.grindDistance * 14))
  board.rail = null
  board.air = true
  board.airTime = 0
  board.vertical = up
}

function beginJump(board: Skate, trick: Trick) {
  board.air = true
  board.airTime = 0
  const lift = trick === 'Сальто' ? 5.15 : 3.72 + board.speed * .078
  board.vertical = Math.max(lift - .12, lift + board.slope)
  board.trick = trick
}

function obstructed(x: number, z: number, board: Skate) {
  return isBlocked(x, z) || rails.some(rail => board.y < rail.height - .15 &&
    x > rail.x - .15 && x < rail.x + rail.length + .15 && Math.abs(z - rail.z) < .23)
}

export function updateSkate(board: Skate, input: SkateInput, delta: number) {
  if (input.action) {
    if (board.rail) {
      leaveRail(board, input.action === 'backflip' ? 4.95 : 3.05)
      if (input.action === 'backflip') board.trick = 'Сальто'
    } else if (!board.air) beginJump(board, input.action === 'backflip' ? 'Сальто' : input.action === 'flip' ? 'Кикфлип' : 'Олли')
    else if (input.action === 'flip' && board.trick !== 'Сальто' && board.airTime < .23 && board.vertical > .45) board.trick = 'Кикфлип'
  }
  const steps = Math.max(1, Math.ceil(delta / .012))
  const dt = delta / steps
  for (let step = 0; step < steps; step++) {
    const rolling = !board.air && !board.rail
    const accel = input.brake ? -7.2 : input.push && rolling ? 4.7 - board.speed * .235 : -.31 - board.speed * .068
    board.speed = Math.max(0, Math.min(11.8, board.speed + accel * dt))
    board.steer += (input.steer - board.steer) * Math.min(1, dt * 12)
    board.push += ((input.push && rolling ? 1 : 0) - board.push) * Math.min(1, dt * 10)
    if (!board.rail) {
      board.yaw -= board.steer * (board.air ? .52 : .73 + 1.25 * Math.min(1, board.speed / 5)) * dt
    }
    const dx = -Math.sin(board.yaw) * board.speed * dt
    const dz = -Math.cos(board.yaw) * board.speed * dt
    const previousX = board.x
    const blocked = obstructed(board.x + dx, board.z + dz, board)
    if (!blocked) {
      board.x += dx
      board.z += dz
    } else {
      if (!obstructed(board.x + dx, board.z, board)) board.x += dx
      if (!obstructed(board.x, board.z + dz, board)) board.z += dz
      board.speed *= Math.max(0, 1 - 9 * dt)
    }
    const ground = rideHeight(board.x, board.z)
    if (board.rail) {
      const rail = board.rail
      board.grindDistance += Math.abs(board.x - previousX)
      if (board.x < rail.x || board.x > rail.x + rail.length || board.speed < 1.2 || blocked) leaveRail(board, .45)
    } else if (board.air) {
      board.airTime += dt
      board.vertical -= 10.9 * dt
      board.y += board.vertical * dt
      const rail = board.trick !== 'Сальто' && board.speed >= 2.4 && board.vertical < .65 && Math.abs(Math.sin(board.yaw)) > .76
        ? rails.find(item => board.x >= item.x && board.x <= item.x + item.length &&
          Math.abs(board.z - item.z) < .22 && Math.abs(board.y - item.height) < .13) : undefined
      if (rail) {
        board.rail = rail
        board.y = rail.height
        board.yaw = Math.sin(board.yaw) < 0 ? -Math.PI / 2 : Math.PI / 2
        board.z = rail.z
        board.air = false
        board.trick = null
        board.grindDistance = 0
      } else if (board.y <= ground && (board.vertical <= 0 || board.y < ground - .03)) {
        if (board.trick === 'Сальто') {
          if (board.airTime >= .81) award(board, 'Сальто', 250)
        } else if (board.trick && board.airTime > .36) {
          const completed = board.trick === 'Кикфлип' && board.airTime < .49 ? 'Олли' : board.trick
          award(board, completed, completed === 'Кикфлип' ? 120 : 40)
        }
        board.y = ground
        board.air = false
        board.vertical = 0
        board.slope = 0
        board.trick = null
      }
    } else if (board.slope > 1.15 && ground - board.y < board.slope * dt * .22) {
      board.air = true
      board.airTime = 0
      board.vertical = board.slope
    } else {
      board.slope = dt ? (ground - board.y) / dt : 0
      board.y = ground
    }
  }
}
