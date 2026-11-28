import type { Point } from './district'
import { mappedCollision, wallContact, type Blocked } from './street-collision'
import { vehicleHeight } from './vehicles'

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

const roadside: readonly Point[] = [
  [21, -302], [61, -245], [-74, -166], [-211, -305], [-272, -346],
  [36, 9], [106, -24], [182, -20], [263, -43], [317, -13], [442, -24],
  [487, -61], [505, -37], [613, -50], [663, -76], [735, -47], [781, -76],
  [817, -61], [919, -74], [980, -94], [1021, -103], [1050, -79], [1142, -98],
  [1183, -119], [1260, -129], [1292, -77], [1157, -200], [294, 101], [565, 78],
]

export const streetBanks: readonly Bank[] = roadside.flatMap(([x, z], index) => {
  const width = index % 3 === 0 ? 2.45 : 2.1
  const length = index % 2 ? 5.5 : 4.5
  const rise = index % 3 === 0 ? .76 : index % 3 === 1 ? .47 : .61
  const profile: readonly Point[] = index % 2 ? [[0, 0], [2, rise], [3.5, rise], [length, 0]] : [[0, 0], [1.2, .11], [2.6, rise], [length, 0]]
  const parts = [x, x + length * .5, x + length]
  if (parts.some(u => [-width / 2, 0, width / 2].some(offset => mappedCollision(u, z + offset, 0, .4)))) return []
  return [{ x, z, width, profile }]
})

const banks = [...skateSpots.flatMap(spot => spot.banks), ...streetBanks]
const rails = skateSpots.flatMap(spot => spot.rails)
const gravity = 8.8

export function rideHeight(x: number, z: number) {
  for (const bank of banks) {
    const u = x - bank.x
    if (u < 0 || u > bank.profile[bank.profile.length - 1][0] || Math.abs(z - bank.z) > bank.width / 2) continue
    for (let i = 1; i < bank.profile.length; i++) {
      const [a, low] = bank.profile[i - 1], [b, high] = bank.profile[i]
      if (u <= b) return low + (high - low) * (u - a) / (b - a)
    }
  }
  return vehicleHeight(x, z)
}

export type Trick = 'Олли' | 'Кикфлип' | 'Хилфлип' | 'Грэб' | 'Мэнуал' | 'Грайнд' | 'Сальто' | 'Спин 360°' | 'Сальто от стены'
export type RideTrick = { label: Trick; points: number; id: number; distance: number }
export type Skate = {
  x: number; z: number; yaw: number; y: number; speed: number; vertical: number
  air: boolean; airTime: number; flightTime: number; slope: number; steer: number; push: number
  clearX: number; clearZ: number; wallIntent: number; wallFacing: number
  trick: Trick | null; rail: Rail | null; grindDistance: number
  score: number; last: RideTrick | null; events: RideTrick[]
  manual: boolean; manualDistance: number; balance: number
  fall: number; collision: number; landed: number
}
export type SkateInput = { push: boolean; brake: boolean; steer: number; manual?: boolean
  action?: 'jump' | 'flip' | 'heel' | 'grab' | 'backflip' | 'spin' | 'wall' }

export function startSkate(spot = 0): Skate {
  const [x, z] = skateSpots[spot].at
  return { x, z, yaw: -Math.PI / 2, y: 0, speed: 0, vertical: 0, air: false, airTime: 0, flightTime: 1, slope: 0, steer: 0, clearX: x, clearZ: z, wallIntent: 0, wallFacing: 0,
    push: 0, trick: null, rail: null, grindDistance: 0, score: 0, last: null, events: [],
    manual: false, manualDistance: 0, balance: 0, fall: 0, collision: 0, landed: 0 }
}

function award(board: Skate, label: Trick, points: number, distance = 0) {
  board.score += points
  board.last = { label, points, distance, id: (board.last?.id ?? 0) + 1 }
  board.events.push(board.last)
}

function endManual(board: Skate) {
  if (board.manualDistance >= 1.8) award(board, 'Мэнуал', 30 + Math.round(board.manualDistance * 9), board.manualDistance)
  board.manual = false
  board.manualDistance = 0
  board.balance = 0
}

function launch(board: Skate, up: number) {
  if (board.manual) endManual(board)
  board.air = true
  board.airTime = 0
  board.vertical = up
  const aboveGround = Math.max(0, board.y - rideHeight(board.x, board.z))
  board.flightTime = Math.max(.12, (up + Math.sqrt(up * up + 2 * gravity * aboveGround)) / gravity)
}

function leaveRail(board: Skate, up: number) {
  if (board.grindDistance > .30) award(board, 'Грайнд', 30 + Math.round(board.grindDistance * 14), board.grindDistance)
  board.rail = null
  launch(board, up)
}

function beginJump(board: Skate, trick: Trick) {
  const lift = trick === 'Сальто' ? 5.15 : trick === 'Кикфлип' || trick === 'Хилфлип' ? 4.55 : 5.85 + board.speed * .082
  launch(board, Math.max(lift - .12, lift + board.slope))
  board.trick = trick
}

function land(board: Skate, ground: number) {
  board.y = ground
  board.air = false
  board.vertical = 0
  board.slope = 0
  board.trick = null
}

function obstructed(x: number, z: number, board: Skate, blocked: Blocked) {
  return blocked(x, z, board.y, .33) || rideHeight(x, z) - board.y > .10 || rails.some(rail => board.y < rail.height - .15 &&
    x > rail.x - .15 && x < rail.x + rail.length + .15 && Math.abs(z - rail.z) < .23)
}

export function updateSkate(board: Skate, input: SkateInput, delta: number, collision = mappedCollision) {
  board.events.length = 0
  board.fall = Math.max(0, board.fall - delta)
  if (board.fall) {
    board.push *= Math.exp(-delta * 10)
    board.speed *= Math.exp(-delta * 7)
    return
  }
  if (input.action === 'wall') board.wallIntent = .88
  else if (input.action) {
    const trick = input.action === 'backflip' ? 'Сальто' : input.action === 'spin' ? 'Спин 360°'
      : input.action === 'flip' ? 'Кикфлип' : input.action === 'heel' ? 'Хилфлип' : input.action === 'grab' ? 'Грэб' : 'Олли'
    if (board.rail) {
      leaveRail(board, trick === 'Кикфлип' ? 4.55 : 5.35)
      board.trick = trick
    } else if (!board.air) beginJump(board, trick)
    else if ((trick === 'Кикфлип' || trick === 'Хилфлип' || trick === 'Грэб') && (board.trick === 'Олли' || !board.trick)
      && board.airTime < (trick === 'Грэб' ? .52 : .23) && board.vertical > .15) board.trick = trick
  }
  const steps = Math.max(1, Math.ceil(delta / .012))
  const dt = delta / steps
  for (let step = 0; step < steps; step++) {
    const rolling = !board.air && !board.rail
    if (input.manual && rolling && !input.push && !input.brake && board.speed > 1.55 && Math.abs(board.slope) < 1.5) {
      board.manual = true
      board.balance += (board.balance * .62 + input.steer * .88 + Math.sin(board.manualDistance * .59 + .42) * .38) * dt
      if (Math.abs(board.balance) > 1) {
        board.manual = false
        board.manualDistance = 0
        board.balance = 0
        board.collision++
        board.fall = .65
        break
      }
    } else if (board.manual) endManual(board)
    const accel = input.brake ? -7.2 : input.push && rolling ? 4.7 - board.speed * .235 : board.manual ? -.26 : -.31 - board.speed * .068
    board.speed = Math.max(0, Math.min(11.8, board.speed + accel * dt))
    board.steer += (input.steer - board.steer) * Math.min(1, dt * 12)
    board.push += ((input.push && rolling ? 1 : 0) - board.push) * Math.min(1, dt * 10)
    if (!board.rail) {
      board.yaw -= board.steer * (board.manual ? .25 : board.air ? .52 : .73 + 1.25 * Math.min(1, board.speed / 5)) * dt
    }
    const forwardX = -Math.sin(board.yaw), forwardZ = -Math.cos(board.yaw)
    if (board.wallIntent > 0) {
      board.wallIntent = Math.max(0, board.wallIntent - dt)
      const normal = board.speed > 1.6 && (!board.air || board.airTime < .63) && !board.rail && board.trick !== 'Сальто от стены'
        ? wallContact(board.x, board.z, board.y, forwardX, forwardZ, .46 + board.speed * dt) : undefined
      if (normal) {
        const [nx, nz] = normal
        board.wallFacing = board.yaw
        const approach = forwardX * nx + forwardZ * nz
        board.yaw = Math.atan2(-(forwardX - 2 * approach * nx), -(forwardZ - 2 * approach * nz))
        board.speed = Math.max(4.2, Math.min(8.2, board.speed * .72))
        board.wallIntent = 0
        board.trick = 'Сальто от стены'
        launch(board, 5.45)
        continue
      }
    }
    const dx = forwardX * board.speed * dt
    const dz = forwardZ * board.speed * dt
    const previousX = board.x
    const previousZ = board.z
    const blocked = obstructed(board.x + dx, board.z + dz, board, collision)
    if (!blocked) {
      board.x += dx
      board.z += dz
    } else {
      if (!obstructed(board.x + dx, board.z, board, collision)) board.x += dx
      if (!obstructed(board.x, board.z + dz, board, collision)) board.z += dz
      const moved = Math.hypot(board.x - previousX, board.z - previousZ)
      if (board.speed > 5.1 && !board.rail && moved < Math.hypot(dx, dz) * .42 && Math.abs(board.slope) < 1.5) {
        board.x = board.clearX
        board.z = board.clearZ
        board.manual = false
        board.manualDistance = 0
        board.wallIntent = 0
        board.collision++
        board.fall = .82
        board.speed *= .24
        land(board, rideHeight(board.x, board.z))
        break
      }
      board.speed *= Math.max(0, 1 - 9 * dt)
    }
    if (board.manual) board.manualDistance += Math.hypot(board.x - previousX, board.z - previousZ)
    const ground = rideHeight(board.x, board.z)
    if (!collision(board.x, board.z, ground, .34)) {
      board.clearX = board.x
      board.clearZ = board.z
    }
    if (board.rail) {
      const rail = board.rail
      board.grindDistance += Math.abs(board.x - previousX)
      if (board.x < rail.x || board.x > rail.x + rail.length || board.speed < 1.2 || blocked) leaveRail(board, .45)
    } else if (board.air) {
      board.airTime += dt
      const oldHeight = board.y
      board.y += board.vertical * dt - .5 * gravity * dt * dt
      board.vertical -= gravity * dt
      const onSurface = oldHeight + .045 >= ground && board.y <= ground && board.vertical <= 0 &&
        !collision(board.x, board.z, ground + .045, .30)
      if (!onSurface && board.vertical < 0 && collision(board.x, board.z, board.y, .33)) {
        board.x = board.clearX
        board.z = board.clearZ
        board.speed *= .24
        board.collision++
        board.fall = .65
        land(board, rideHeight(board.x, board.z))
        break
      }
      const rail = (board.trick === null || board.trick === 'Олли' || board.trick === 'Кикфлип') && board.speed >= 2.4 && board.vertical < .65 && Math.abs(Math.sin(board.yaw)) > .76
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
        board.landed++
        if (board.trick === 'Сальто') {
          if (board.airTime >= board.flightTime * .87) award(board, 'Сальто', 250)
        } else if (board.trick === 'Спин 360°' || board.trick === 'Сальто от стены') {
          if (board.airTime >= board.flightTime * .72) award(board, board.trick, board.trick === 'Спин 360°' ? 320 : 420)
        } else if (board.trick && board.airTime > .36) {
          const flip = board.trick === 'Кикфлип' || board.trick === 'Хилфлип'
          const completed = flip && board.airTime < .49 ? 'Олли' : board.trick
          award(board, completed, completed === 'Грэб' ? 105 : completed === 'Кикфлип' ? 120 : completed === 'Хилфлип' ? 145 : 40)
        }
        land(board, ground)
      }
    } else if (ground < board.y - .13 || board.slope > 1.15 && ground - board.y < board.slope * dt * .22) {
      launch(board, Math.max(0, board.slope))
    } else {
      board.slope = dt ? Math.max(-5.5, Math.min(5.5, (ground - board.y) / dt)) : 0
      board.y = ground
    }
  }
}
