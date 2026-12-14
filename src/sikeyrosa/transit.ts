import * as T from 'three'
import { canvasTexture } from '../facade'
import type { createStreetCollision } from './street-collision'
import { placeStops, placeTrafficSignals } from './street-layout'

const box = new T.BoxGeometry(1, 1, 1)
const post = new T.CylinderGeometry(1, 1, 1, 10)
const plane = new T.PlaneGeometry(1, 1)
const round = new T.CircleGeometry(1, 24)
const trimRing = new T.RingGeometry(.85, 1, 20)
const paint = (color: string, roughness = .79) => new T.MeshStandardMaterial({ color, roughness })

function piece(parent: T.Group, material: T.Material, x: number, y: number, z: number,
  width: number, height: number, depth: number, shape: T.BufferGeometry = box) {
  const mesh = new T.Mesh(shape, material)
  mesh.position.set(x, y, z)
  mesh.scale.set(width, height, depth)
  parent.add(mesh)
  return mesh
}

function lettering(text: string, subtitle: string) {
  const sign = canvasTexture(640, 172, ctx => {
    ctx.fillStyle = '#24495d'
    ctx.fillRect(0, 0, 640, 172)
    ctx.fillStyle = '#e6e3d5'
    ctx.fillRect(12, 12, 616, 148)
    ctx.fillStyle = '#24495d'
    ctx.fillRect(23, 24, 107, 124)
    ctx.fillStyle = '#efeddf'
    ctx.beginPath()
    ctx.roundRect(41, 46, 70, 67, 8)
    ctx.fill()
    ctx.fillStyle = '#24495d'
    ctx.fillRect(47, 52, 58, 31)
    for (const x of [51, 101]) {
      ctx.beginPath()
      ctx.arc(x, 100, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillRect(44, 107, 13, 17)
    ctx.fillRect(94, 107, 13, 17)
    ctx.fillStyle = '#263d46'
    ctx.font = 'bold 43px Arial'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 150, 67, 453)
    ctx.font = 'bold 26px Arial'
    ctx.fillText(subtitle, 150, 120, 453)
  })
  return new T.MeshBasicMaterial({ map: sign, toneMapped: false })
}

export function addTransit(scene: T.Scene, collision: ReturnType<typeof createStreetCollision>) {
  const stopRoot = new T.Group(), signalRoot = new T.Group()
  stopRoot.name = 'Transit stops'
  signalRoot.name = 'Traffic signals'
  scene.add(stopRoot, signalRoot)
  const frame = paint('#465753'), edge = paint('#6f817d'), roof = paint('#697574')
  const paving = paint('#b3aea2'), slat = paint('#aa8261'), charcoal = paint('#272c31')
  const galv = paint('#808786'), frosted = paint('#c0cfc8')
  const glass = new T.MeshPhysicalMaterial({
    color: '#91b5ae', transparent: true, opacity: .20, roughness: .34, metalness: .13, side: T.DoubleSide, depthWrite: false,
  })
  const paper = new T.MeshBasicMaterial({ map: canvasTexture(270, 350, ctx => {
    ctx.fillStyle = '#dfdfcc'
    ctx.fillRect(0, 0, 270, 350)
    ctx.fillStyle = '#325667'
    ctx.fillRect(0, 0, 270, 51)
    ctx.fillStyle = '#f1ebde'
    ctx.font = 'bold 24px Arial'
    ctx.fillText('СХЕМА МАРШРУТА', 9, 33, 248)
    ctx.strokeStyle = '#74908a'
    ctx.lineWidth = 6
    ctx.beginPath(); ctx.moveTo(40, 100); ctx.lineTo(95, 137); ctx.lineTo(81, 185); ctx.lineTo(222, 221); ctx.stroke()
    ctx.fillStyle = '#568474'
    for (const [x, y] of [[40,100],[93,136],[81,185],[139,200],[221,221]]) {
      ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill()
    }
    for (let y = 257; y < 328; y += 16) ctx.fillRect(27, y, 170 + y % 41, 3)
  }), toneMapped: false })
  for (const stop of placeStops(collision.blocked)) {
    const group = new T.Group()
    group.name = stop.name
    group.position.set(stop.at[0],0,stop.at[1])
    group.rotation.y = stop.yaw
    group.userData = { shelter: stop.shelter, length: stop.length }
    stopRoot.add(group)
    const width = stop.length
    const name = stop.name.replace('улица Сикейроса, ', '').replace('улица ', 'ул. ').replace('проспект ', 'пр. ')
    const sign = lettering(name[0].toUpperCase() + name.slice(1), stop.shelter ? 'ОСТАНОВКА ОБЩЕСТВЕННОГО ТРАНСПОРТА' : 'ОСТАНОВОЧНЫЙ ПУНКТ')
    const hit = (x: number, z: number, w: number, d: number, h: number) => {
      const px = stop.at[0] + Math.cos(stop.yaw) * x + Math.sin(stop.yaw) * z
      const pz = stop.at[1] - Math.sin(stop.yaw) * x + Math.cos(stop.yaw) * z
      collision.box(px,pz,w,d,h,stop.yaw)
    }
    if (!stop.shelter) {
      piece(group, galv, 0, 1.24, 0, .057, 2.48, .057, post)
      piece(group, frame, 0, 2.32, 0, .72, .29, .065)
      piece(group, sign, 0, 2.32, .037, .70, .26, 1, plane)
      piece(group, sign, 0, 2.32, -.037, .70, .26, 1, plane).rotation.y = Math.PI
      hit(0, 0, .12, .12, 2.48)
      continue
    }
    piece(group, paving, 0, .040, .09, width + .36, .061, 2.10)
    const section = new T.Shape()
    section.moveTo(-1.07, 2.39)
    section.quadraticCurveTo(0, 2.74, 1.11, 2.40)
    section.lineTo(1.11, 2.31)
    section.quadraticCurveTo(0, 2.64, -1.07, 2.30)
    section.closePath()
    const canopy = new T.ExtrudeGeometry(section, { depth: width + .38, bevelEnabled:false, curveSegments:10 })
      .rotateY(Math.PI / 2).translate(-(width + .38) / 2, 0, 0)
    group.add(new T.Mesh(canopy, roof))
    piece(group, edge, 0, 2.34, 1.08, width + .39, .104, .082)
    piece(group, edge, 0, 2.34, -1.09, width + .39, .104, .082)
    piece(group, frame, 0, 2.31, .985, width, .15, .12)
    piece(group, sign, 0, 2.31, 1.051, Math.min(2.98, width * .74), .205, 1, plane)
    for (const x of [-width / 2, -width / 6, width / 6, width / 2]) {
      piece(group, frame, x, 1.214, -.86, .087, 2.34, .094)
    }
    for (const end of [-1, 1]) {
      const x = width / 2 * end
      piece(group, frame, x, 1.21, .87, .084, 2.34, .084)
      piece(group, glass, x, 1.27, -.055, .029, 1.95, 1.61)
      for (const y of [.29, 1.44, 2.27]) piece(group, edge, x, y, -.01, .046, .039, 1.73)
      hit(x, -.01, .10, 1.78, 2.35)
    }
    for (const index of [-1,0,1]) {
      const x = index * width / 3
      piece(group, glass, x, 1.28, -.859, width / 3 - .084, 1.95, .021)
      const dots = Math.floor(width / 3 / .11)
      for (let i=0; i<dots; i++) {
        piece(group, frosted, x + (i - (dots - 1) / 2) * .11, 1.51, -.839, .026, .026, .009)
      }
    }
    for (const y of [.27,2.27]) piece(group, edge, 0, y, -.855, width, .046, .10)
    hit(0, -.86, width, .11, 2.35)
    const seat = width * .53, seatX = width * .16
    for (const offset of [-.14, -.045, .05, .145]) piece(group, slat, seatX, .486, -.39 + offset, seat, .047, .076)
    for (const y of [.78, .887]) piece(group, slat, seatX, y, -.65, seat, .076, .036)
    for (const offset of [-seat * .38, seat * .38]) {
      piece(group, frame, seatX + offset, .267, -.38, .071, .402, .28)
      piece(group, frame, seatX + offset, .437, -.51, .072, .055, .39)
      piece(group, frame, seatX + offset, .67, -.679, .043, .50, .048)
    }
    hit(seatX, -.455, seat, .502, .93)
    piece(group, frame, -width * .333, 1.50, -.812, .55, .72, .074)
    piece(group, paper, -width * .333, 1.50, -.769, .50, .666, 1, plane)
    piece(group, frosted, 0, 2.433, 0, Math.min(2.2, width * .55), .025, .078)
  }
  const off = ['#493330', '#554128', '#285342'].map(color => paint(color, .49))
  const on = ['#ff4c42', '#ffb234', '#56de7a'].map(color => new T.MeshBasicMaterial({ color, toneMapped: false }))
  const figure = (ctx: CanvasRenderingContext2D, color: string, walking: boolean) => {
    ctx.fillStyle = color
    ctx.beginPath(); ctx.arc(48, 23, 8, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(48, 36); ctx.lineTo(48, 57)
    ctx.moveTo(34, 50); ctx.lineTo(48, 36); ctx.lineTo(62, walking ? 53 : 50)
    ctx.moveTo(walking ? 32 : 39, 78); ctx.lineTo(48, 57); ctx.lineTo(walking ? 66 : 57, 78); ctx.stroke()
  }
  const pedestrianOn = [false, true].map(walking => new T.MeshBasicMaterial({
    map: canvasTexture(96, 96, ctx => {
      ctx.fillStyle = walking ? '#172e23' : '#321f1e'
      ctx.fillRect(0, 0, 96, 96)
      figure(ctx, walking ? '#72fa9b' : '#ff685e', walking)
    }), toneMapped: false,
  }))
  const crossingSign = new T.MeshBasicMaterial({
    map: canvasTexture(96, 96, ctx => {
      ctx.fillStyle = '#ecebdf'; ctx.fillRect(0, 0, 96, 96)
      ctx.fillStyle = '#245996'; ctx.fillRect(4, 4, 88, 88)
      ctx.fillStyle = '#f1eee0'
      ctx.beginPath(); ctx.moveTo(48,12); ctx.lineTo(83,77); ctx.lineTo(13,77); ctx.closePath(); ctx.fill()
      ctx.save(); ctx.translate(17, 18); ctx.scale(.64, .64)
      figure(ctx, '#232930', true)
      ctx.restore()
      ctx.fillStyle = '#232930'
      for (const x of [25, 38, 51, 64]) ctx.fillRect(x, 70, 7, 4)
    }), toneMapped: false,
  })
  const displays: {
    lenses: { mesh: T.Mesh; channel: number }[]; pedestrian: boolean; offset: number
  }[] = []
  for (const [index, signal] of placeTrafficSignals(collision.blocked).entries()) {
    const group = new T.Group()
    const pedestrian = signal.kind === 'pedestrian', sign = signal.kind === 'sign'
    group.name = sign ? 'Crossing sign' : pedestrian ? 'Pedestrian signal' : 'Vehicle signal'
    group.userData.crossing = signal.crossing
    group.position.set(signal.at[0], 0, signal.at[1])
    group.rotation.y = signal.yaw
    signalRoot.add(group)
    const height = sign ? 2.45 : pedestrian ? 2.70 : 3.78
    piece(group, galv, 0, height / 2, 0, .058, height, .058, post)
    piece(group, charcoal, 0, .104, 0, .087, .19, .087, post)
    collision.circle(signal.at[0], signal.at[1], .105, height)
    if (sign) {
      piece(group, galv, 0, height, .035, .66, .66, .039)
      piece(group, crossingSign, 0, height, .057, .65, .65, 1, plane)
      piece(group, crossingSign, 0, height, .013, .65, .65, 1, plane).rotation.y = Math.PI
      continue
    }
    const cells = pedestrian ? [0,2] : [0,1,2]
    const lenses = cells.map((channel, i) => {
      const y = height - .32 + ((cells.length - 1) / 2 - i) * .278
      piece(group, charcoal, 0, y, .331, .126, .126, 1, trimRing)
      piece(group, charcoal, 0, y + .106, .379, .22, .051, .14)
      const mesh = piece(group, off[channel], 0, y, .335, .104, .104, 1, round)
      return { mesh, channel }
    })
    piece(group, galv, 0, height - .32, .13, .065, .085, .24)
    piece(group, charcoal, 0, height - .32, .233, .37, .268 * cells.length + .07, .19)
    const offset = signal.crossing ? [...signal.crossing].reduce((sum, char) => sum + char.charCodeAt(0), 0) : index * 3
    displays.push({ lenses, pedestrian, offset })
  }
  let previousSecond = -1
  return (time: number) => {
    const second = Math.floor(time)
    if (previousSecond === second) return
    previousSecond = second
    for (const { lenses, pedestrian, offset } of displays) {
      const phase = (second + offset) % 30
      const active = pedestrian ? (phase >= 19 && phase < 27 ? 2 : 0)
        : phase < 15 ? 2 : phase < 17 ? 1 : 0
      for (const { mesh, channel } of lenses) {
        mesh.material = active !== channel ? off[channel] : pedestrian ? pedestrianOn[channel === 2 ? 1 : 0] : on[channel]
      }
    }
  }
}
