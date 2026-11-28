import * as T from 'three'
import { canvasTexture } from '../facade'
import type { Blocked } from './street-collision'
import { makeAvatar } from './skate-avatar'
import { fitMeshyDeck, loadMeshyDeck } from './skate-meshy'
import { skateSpots, streetBanks, type Bank, type Skate } from './skate'

const paint = (color: string, map?: T.Texture) => new T.MeshStandardMaterial({ color, map: map ?? null, roughness: .87 })
const boxShape = new T.BoxGeometry(1, 1, 1)
const lime = '#d5e680'

function part(parent: T.Object3D, shape: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
  const piece = new T.Mesh(shape, material)
  piece.position.set(x, y, z)
  parent.add(piece)
  return piece
}

function box(parent: T.Object3D, material: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const piece = part(parent, boxShape, material, x, y, z)
  piece.scale.set(w, h, d)
  return piece
}

function boardModel(parent: T.Group) {
  const deck = new T.Shape()
  deck.moveTo(-.101, -.275)
  deck.quadraticCurveTo(-.104, -.407, 0, -.412)
  deck.quadraticCurveTo(.104, -.407, .101, -.275)
  deck.lineTo(.101, .271)
  deck.quadraticCurveTo(.102, .402, 0, .412)
  deck.quadraticCurveTo(-.102, .402, -.101, .271)
  deck.closePath()
  const shape = new T.ExtrudeGeometry(deck, { depth: .013, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2)
  const pos = shape.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + .032 * Math.max(0, (Math.abs(pos.getZ(i)) - .247) / .168) ** 1.5)
  shape.computeVertexNormals()
  const wood = paint('#ab7a50'), grip = paint('#272929'), graphics = paint(lime)
  const hardware = paint('#5b5e67'), rubber = paint('#ded3a7')
  part(parent, shape, wood, 0, .083, 0)
  const gripLayer = part(parent, shape, grip, 0, .097, 0)
  gripLayer.scale.set(.976, .02, .987)
  box(parent, graphics, 0, .081, -.02, .18, .011, .25)
  const wheelShape = new T.CylinderGeometry(.031, .031, .03, 15).rotateZ(Math.PI / 2)
  const wheels: T.Mesh[] = []
  for (const z of [-.23, .23]) {
    box(parent, hardware, 0, .038, z, .198, .045, .023)
    for (const x of [-.096, .096]) wheels.push(part(parent, wheelShape, rubber, x, .031, z))
  }
  return wheels
}

function parkBanks(park: T.Group, bank: Bank, plywood: T.Material, frame: T.Material, steel: T.Material) {
  const outline = new T.Shape()
  const [first, ...rest] = bank.profile
  outline.moveTo(first[0], first[1])
  rest.forEach(([x, y]) => outline.lineTo(x, y))
  outline.closePath()
  const side = new T.ExtrudeGeometry(outline, { depth: bank.width, bevelEnabled: false })
  part(park, side, frame, bank.x, .01, bank.z - bank.width / 2)
  for (let i = 1; i < bank.profile.length; i++) {
    const [x0, y0] = bank.profile[i - 1], [x1, y1] = bank.profile[i]
    const segment = box(park, plywood, bank.x + (x1 + x0) / 2, .012 + (y0 + y1) / 2, bank.z,
      Math.hypot(x1 - x0, y1 - y0) + .005, .022, bank.width + .022)
    segment.rotation.z = Math.atan2(y1 - y0, x1 - x0)
    if (y1 > .35) box(park, steel, bank.x + x1, .023 + y1, bank.z, .045, .015, bank.width + .04)
  }
}

export function skateView(scene: T.Scene, pavement: T.Material, blocked: Blocked) {
  const root = new T.Group()
  root.visible = false
  scene.add(root)

  const park = new T.Group()
  const rider = new T.Group()
  root.add(park, rider)
  const frame = new T.Group(), deck = new T.Group(), figure = new T.Group()
  rider.add(frame)
  frame.add(deck, figure)
  let deckHeight = .111
  figure.position.y = deckHeight
  const stockDeck = new T.Group()
  deck.add(stockDeck)
  const wheels = boardModel(stockDeck)
  const avatar = makeAvatar(figure)
  let deckLoad: Promise<void> | undefined

  const trim = paint(lime), sides = paint('#47665c'), steel = paint('#b3b9b7')
  const plywood = paint('#ddd2ae', canvasTexture(256, 256, ctx => {
    ctx.fillStyle = '#c4a675'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 4 ? '#75573526' : '#e2d3a247'
      ctx.fillRect(i * 78 % 256, i * 7 % 256, 31 + i * 3 % 90, 1)
    }
    ctx.fillStyle = '#6e5538a0'
    ctx.fillRect(0, 0, 256, 2)
    ctx.fillRect(0, 254, 256, 2)
  }))
  const shade = canvasTexture(96, 96, ctx => {
    const gradient = ctx.createRadialGradient(48, 48, 5, 48, 48, 47)
    gradient.addColorStop(0, '#14231ec6')
    gradient.addColorStop(.54, '#172b2262')
    gradient.addColorStop(1, '#18272200')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 96, 96)
  })
  const shadow = part(root, new T.PlaneGeometry(1.38, 1.56).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }), 0, .077, 0)

  for (const spot of skateSpots) {
    const [l, n, r, s] = spot.area
    const floor = new T.PlaneGeometry(r - l, s - n).rotateX(-Math.PI / 2)
    const uv = floor.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (r - l) / 5.2, uv.getY(i) * (s - n) / 5.2)
    part(park, floor, pavement, (l + r) / 2, .050, (n + s) / 2)
    for (const z of [n + .27, s - .27]) box(park, trim, (l + r) / 2, .055, z, r - l - .5, .007, .059)
    for (const side of [-1, 1]) {
      const arrow = box(park, trim, spot.at[0] + 2.1, .053, spot.at[1] + side * .29, .86, .007, .075)
      arrow.rotation.y = side * .81
    }
    for (const bank of spot.banks) parkBanks(park, bank, plywood, sides, steel)
    for (const rail of spot.rails) {
      const { x, z, length, height } = rail
      box(park, steel, x + length / 2, height - .013, z, length, .044, .056)
      for (const position of [x + .42, x + length - .42]) {
        box(park, sides, position, height / 2, z, .065, height, .078)
        box(park, trim, position, .044, z, .23, .025, .24)
      }
    }
  }

  for (const bank of streetBanks) parkBanks(park, bank, plywood, sides, steel)

  let clock = 0, direction = -Math.PI / 2
  const cameraPoint = new T.Vector3()
  function cameraAt(camera: T.PerspectiveCamera, board: Skate, orbit: number, dt: number, immediate = false) {
    const target = board.yaw + orbit
    const turn = Math.atan2(Math.sin(target - direction), Math.cos(target - direction))
    direction += immediate ? turn : turn * (1 - Math.exp(-dt * 6))
    const distance = 4.1 + board.speed * .115
    const mx = Math.sin(direction), mz = Math.cos(direction)
    let reach = 1
    const rise = 2.36 + board.speed * .055
    for (let sample = 1; sample <= 15; sample++) {
      const t = sample / 15
      if (blocked(board.x + mx * distance * t, board.z + mz * distance * t, board.y + 1.12 + (rise - 1.12) * t, .19)) {
        reach = Math.max(.06, (sample - 1) / 15)
        break
      }
    }
    cameraPoint.set(board.x + mx * distance * reach, board.y + rise, board.z + mz * distance * reach)
    camera.position.lerp(cameraPoint, immediate ? 1 : 1 - Math.exp(-dt * 10))
    if (blocked(camera.position.x, camera.position.z, camera.position.y, .19)) camera.position.copy(cameraPoint)
    camera.lookAt(board.x - Math.sin(direction) * 1.38, board.y + 1.02, board.z - Math.cos(direction) * 1.38)
  }

  return {
    root, avatar,
    loadDefault() {
      deckLoad ??= loadMeshyDeck().then(gltf => {
        const fitted = fitMeshyDeck(gltf.scene)
        fitted.alignment.name = 'Meshy skateboard'
        deck.add(fitted.alignment)
        deckHeight = fitted.standingHeight
        stockDeck.visible = false
      }).catch(error => { console.warn('Built-in skateboard unavailable', error) })
      return Promise.all([avatar.loadDefault(), deckLoad])
    },
    render(camera: T.PerspectiveCamera, board: Skate, orbit: number, delta: number, immediate = false) {
      clock += delta
      rider.position.set(board.x, board.y + .05, board.z)
      rider.rotation.y = board.yaw
      frame.rotation.z = -board.steer * .14
      frame.rotation.x = board.air ? Math.max(-.31, Math.min(.30, board.vertical * .075)) : -Math.atan2(board.slope, 1 + board.speed) * .86
      const flip = board.trick === 'Кикфлип' && board.air ? Math.min(1, board.airTime / .50) : 0
      deck.rotation.y = board.trick === 'Спин 360°' && board.air
        ? T.MathUtils.smoothstep(board.airTime / board.flightTime, .08, .91) * Math.PI * 2 : 0
      deck.rotation.z = flip * Math.PI * 2
      figure.position.y = deckHeight + Math.sin(flip * Math.PI) * .119
      for (const wheel of wheels) wheel.rotation.x -= board.speed * delta / .031
      avatar.pose(board, clock, delta)
      shadow.position.x = board.x
      shadow.position.z = board.z
      shadow.material.opacity = Math.max(.16, .8 - .44 * board.y)
      cameraAt(camera, board, orbit, delta, immediate)
    },
  }
}
