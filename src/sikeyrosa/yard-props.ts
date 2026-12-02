/// <reference types="vite/client" />
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { canvasTexture } from '../facade'
import { district, spawn, stages, type Point } from './district'
import { skateSpots, streetBanks } from './skate'
import type { createStreetCollision } from './street-collision'
import printsUrl from './assets/yard-prints.webp?inline'

type Theme = 'phone' | 'crt' | 'noodles' | 'floppy' | 'disc' | 'club' | 'payphone' | 'cat' | 'tapes' | 'portable' | 'modem' | 'magazines' | 'diskettes'
export type YardFind = { id: string; title: string; at: Point }
type Site = { theme: Theme; title: string; spots: readonly Point[]; yaw: number; radius: number; height: number }
const sites: readonly Site[] = [
  { theme: 'phone', title: 'Памятник пропущенному', spots: [[575, -99.6], [574, -82], [595, -102.5]], yaw: -1.30, radius: 1.02, height: 3.55 },
  { theme: 'crt', title: 'Три канала без сигнала', spots: [[581.1, -82.1], [597, -96.8], [569, -81.6]], yaw: -2.35, radius: 1.40, height: 2.67 },
  { theme: 'noodles', title: 'Три минуты', spots: [[887, -58.4], [888, -53.5], [879, -46.5]], yaw: -1.52, radius: 1.17, height: 2.55 },
  { theme: 'floppy', title: 'Сохранись', spots: [[1126, -101.4], [1117, -91.7], [1137, -104.8]], yaw: -1.65, radius: 1.45, height: 3.1 },
  { theme: 'disc', title: 'Все драйвера 2004', spots: [[1128.7, -98.6], [1135.8, -99.4], [1143.6, -91.1]], yaw: -1.23, radius: 1.18, height: 2.93 },
  { theme: 'club', title: 'Клуб Пинг 999', spots: [[-10.8, -319.6], [23, -306.8], [22.9, -314.4]], yaw: .10, radius: 1.53, height: 2.45 },
  { theme: 'payphone', title: 'Мам, не бери трубку', spots: [[537.2, -137.7], [544.5, -140], [535.3, -127.6]], yaw: -1.17, radius: .72, height: 2.36 },
  { theme: 'cat', title: 'Превед, кот', spots: [[843.6, -43.1], [829.9, -41], [857.5, -57.6]], yaw: 2.54, radius: .89, height: 1.96 },
  { theme: 'tapes', title: 'Записано с радио', spots: [[1175, -78.8], [1163.4, -74], [1161.1, -88.9]], yaw: -1.55, radius: .73, height: 1.16 },
  { theme: 'portable', title: 'Батарейки сели', spots: [[607, -69], [484, -57], [521, -63]], yaw: -.45, radius: 1.03, height: 2.7 },
  { theme: 'modem', title: 'Интернет после одиннадцати', spots: [[472, -37], [437.2, -40.5], [720.8, -55.4]], yaw: .15, radius: .86, height: 1.78 },
  { theme: 'magazines', title: 'Свежий номер 2005', spots: [[22.9, -314.4], [23, -306.8], [24.6, -308.7]], yaw: -.23, radius: .68, height: 1.51 },
  { theme: 'diskettes', title: 'Папка Очень важно', spots: [[867, -63.7], [886.6, -48.3], [902, -51]], yaw: .22, radius: .72, height: .83 },
]

const routeKinds = new Set(['road', 'pedestrian', 'footway', 'path', 'crossing', 'cycleway', 'steps', 'tram', 'track'])
const routes = district.lines.filter(line => routeKinds.has(line.kind)).map(line => ({
  points: line.points, half: line.kind === 'road' ? (line.width ?? 4.4) / 2 : line.kind === 'pedestrian' ? 2 : 1,
}))
const ramps = [...skateSpots.flatMap(spot => spot.banks), ...streetBanks]
const questLocations = [spawn, ...stages.map(stage => stage.at)]

function nearRoute(x: number, z: number, radius: number) {
  return routes.some(({ points, half }) => {
    const limit = radius + half + .14
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i]
      if (x < Math.min(ax, bx) - limit || x > Math.max(ax, bx) + limit ||
          z < Math.min(az, bz) - limit || z > Math.max(az, bz) + limit) continue
      const dx = bx - ax, dz = bz - az
      const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) < limit) return true
    }
    return false
  })
}

function placement(site: Site, collision: ReturnType<typeof createStreetCollision>) {
  const size = site.radius
  return site.spots.find(([x, z]) => {
    if (nearRoute(x, z, size)) return false
    if (questLocations.some(([a, b]) => Math.hypot(x - a, z - b) < size + 2.8)) return false
    if (skateSpots.some(({ area: [left, near, right, far] }) =>
      x > left - size && x < right + size && z > near - size && z < far + size)) return false
    if (ramps.some(ramp => x > ramp.x - size - 2 && x < ramp.x + ramp.profile.at(-1)![0] + size + 2 &&
      Math.abs(z - ramp.z) < ramp.width / 2 + size + .8)) return false
    return !collision.blocked(x, z, 0, size + .10) && Array.from({ length: 8 }, (_, i) => i * Math.PI / 4)
      .every(angle => !collision.blocked(x + size * Math.cos(angle), z + size * Math.sin(angle), 0, .20))
  })
}

const tint = (color: string, roughness = .83) => new T.MeshStandardMaterial({ color, roughness })
const basic = (map: T.Texture) => new T.MeshBasicMaterial({ map, toneMapped: false })
type Display = { title: string; line: string; background: string; color: string }
type Monitor = { casing: T.Material; title: string; line: string; color: string }

function surfaceLabel(width: number, height: number, title: string, line: string, bg: string, ink: string) {
  return canvasTexture(width, height, ctx => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = ink + '8c'
    ctx.strokeRect(width * .025, height * .065, width * .95, height * .87)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.font = `900 ${line ? height * .37 : height * .52}px system-ui, sans-serif`
    ctx.fillText(title, width * .5, height * (line ? .37 : .52), width * .91)
    if (line) {
      ctx.font = `700 ${height * .20}px ui-monospace, monospace`
      ctx.fillText(line, width * .5, height * .73, width * .9)
    }
  })
}

export function addYardProps(scene: T.Scene, collision: ReturnType<typeof createStreetCollision>) {
  const root = new T.Group()
  root.name = 'Severny Kontur · artefacts'
  scene.add(root)
  const cube = new T.BoxGeometry(1, 1, 1)
  const soft = new RoundedBoxGeometry(1, 1, 1, 2, .095)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 28)
  const plane = new T.PlaneGeometry(1, 1)
  const cream = tint('#d5c7a8'), ink = tint('#222b33'), dark = tint('#373838'), silver = tint('#9baca8', .63)
  const blue = tint('#385a80'), turquoise = tint('#4a8f80'), mustard = tint('#d3aa5b'), cherry = tint('#a44949')
  const olive = tint('#b4b484'), orange = tint('#c7734b'), browns = tint('#745b47'), concrete = tint('#777974')
  const glow = new T.MeshBasicMaterial({ color: '#bfff88', toneMapped: false })
  const halo = new T.MeshBasicMaterial({ color: '#525c40', toneMapped: false })
  const screenGlass = tint('#192229', .39)
  const keyLegends = new T.MeshBasicMaterial({
    map: canvasTexture(240, 168, ctx => {
      ctx.fillStyle = '#283b44'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '800 18px ui-monospace, monospace'
      for (const [i, digit] of Array.from('123456789*0#').entries()) {
        ctx.fillText(digit, (i % 3 + .5) * 80, (Math.floor(i / 3) + .5) * 42)
      }
    }), transparent: true, depthWrite: false, toneMapped: false,
  })
  const oscillators: { light: T.Mesh; bias: number }[] = []
  const screens: { texture: T.CanvasTexture; display: Display; offset: number }[] = []
  const printMap = canvasTexture(900, 600, ctx => {
    ctx.fillStyle = '#5c756c'
    ctx.fillRect(0, 0, 900, 600)
  })
  const sheet = new Image()
  sheet.onload = () => {
    const canvas = printMap.image as HTMLCanvasElement
    canvas.getContext('2d')!.drawImage(sheet, 0, 0, 900, 600)
    printMap.needsUpdate = true
  }
  sheet.src = printsUrl
  const printed = tint('#fff1d6')
  printed.map = printMap
  const tiles = Array.from({ length: 6 }, (_, id) => {
    const tile = plane.clone()
    const uv = tile.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (id % 3 + .025 + uv.getX(i) * .95) / 3,
      (1 - Math.floor(id / 3) + .025 + uv.getY(i) * .95) / 2)
    return tile
  })
  const shadow = new T.MeshBasicMaterial({ map: canvasTexture(64, 64, ctx => {
    const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 31)
    fade.addColorStop(0, '#1a1b1b8c')
    fade.addColorStop(.59, '#1a1b1b48')
    fade.addColorStop(1, '#1a1b1b00')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 64, 64)
  }), transparent: true, depthWrite: false, toneMapped: false })

  function piece(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
    w: number, h: number, d = 1, geom: T.BufferGeometry = cube) {
    const mesh = new T.Mesh(geom, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  function label(parent: T.Object3D, title: string, line: string, background: string, color: string,
    x: number, y: number, z: number, w: number, h: number) {
    return piece(parent, basic(surfaceLabel(512, 220, title, line, background, color)), x, y, z, w, h, 1, plane)
  }
  const cover = (parent: T.Object3D, tile: number, x: number, y: number, z: number, size: number) =>
    piece(parent, printed, x, y, z, size, size, 1, tiles[tile])
  function base(parent: T.Object3D, width: number, height: number, depth: number) {
    piece(parent, concrete, 0, height / 2, 0, width, height, depth, soft)
  }
  function lcd(parent: T.Object3D, text: Display, x: number, y: number, z: number, w: number, h: number, animate = false) {
    const texture = surfaceLabel(320, 220, text.title, text.line, text.background, text.color)
    piece(parent, basic(texture), x, y, z, w, h, 1, plane)
    if (animate) screens.push({ texture, display: text, offset: screens.length * 1.37 })
  }
  function keypad(parent: T.Object3D, x: number, y: number, z: number, scale: number) {
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      piece(parent, row === 0 ? silver : cream, x + (col - 1) * scale, y - row * scale * .58, z,
        scale * .82, scale * .38, scale * .20, soft)
    }
    piece(parent, keyLegends, x, y - scale * .87, z + scale * .105, scale * 3, scale * 2.32, 1, plane)
  }
  function monitor(parent: T.Object3D, unit: Monitor, x: number, y: number, z: number, s: number, animate = false) {
    piece(parent, unit.casing, x, y, z, s * 1.24, s * .89, s * .85, soft)
    piece(parent, screenGlass, x - s * .063, y + s * .047, z + s * .424, s * 1.02, s * .704, s * .059, soft)
    lcd(parent, { title: unit.title, line: unit.line, background: '#112c30', color: unit.color },
      x - s * .066, y + s * .048, z + s * .458, s * .923, s * .589, animate)
    piece(parent, glow, x + s * .46, y - s * .325, z + s * .428, s * .038, s * .029, s * .026)
    for (let i = 0; i < 5; i++) piece(parent, dark, x + s * .565, y - s * .165 + i * s * .053, z + s * .424, s * .052, s * .019, s * .015)
  }
  function tower(parent: T.Object3D, x: number, y: number, z: number) {
    piece(parent, cream, x, y, z, .24, .60, .46, soft)
    for (const offset of [.02,.12,.21]) piece(parent, dark, x, y + offset, z + .231, .174, .022, .017)
    piece(parent, glow, x + .054, y - .18, z + .235, .025, .02, .014)
  }
  function crate(parent: T.Object3D, x: number, y: number, z: number, w: number, h: number) {
    piece(parent, browns, x, y, z, w, h, w * .67)
    for (const offset of [-.24, 0, .24]) {
      piece(parent, mustard, x, y + offset * h, z + w * .337, w, .021, .011)
    }
  }

  const builds: Record<Theme, (group: T.Group) => void> = {
    phone(group) {
      base(group, 1.64, .29, .95)
      label(group, 'ВЕЧНЫЙ Т9', 'ПАМЯТНИК ПРОПУЩЕННОМУ', '#2a3637', '#ffe8aa', 0, .151, .48, 1.35, .22)
      piece(group, ink, 0, 1.97, 0, 1.38, 3.23, .62, soft)
      piece(group, blue, 0, 1.94, .303, 1.26, 3.06, .105, soft)
      piece(group, silver, 0, 2.59, .365, 1.015, 1.04, .075, soft)
      lcd(group, { title: 'МАМА', line: '17 ПРОПУЩЕННЫХ', background: '#a2b876', color: '#273925' },
        0, 2.57, .41, .83, .67)
      keypad(group, 0, 1.68, .385, .328)
      for (let i = -2; i <= 2; i++) piece(group, ink, i * .12, 3.25, .374, .077, .035, .031, soft)
      label(group, 'T9', 'СЛОВАРЬ В ОТПУСКЕ', '#263943', '#c8d6d1', 0, .57, .387, .76, .23)
    },
    crt(group) {
      base(group, 2.6, .16, 1.05)
      piece(group, dark, .65, .224, .01, 1.15, .128, .82, soft)
      label(group, 'VHS', '', '#30343d', '#ddcd9c', .65, .223, .426, .37, .082)
      const models = [
        { at: [-.66, .658, .033], s: 1.12, mat: cream, title: 'СИГНАЛА НЕТ', line: 'КАНАЛ 01' },
        { at: [.65, .724, .01], s: .98, mat: blue, title: 'ПРЕВЕД', line: 'КАНАЛ 02' },
        { at: [.12, 1.588, -.14], s: .97, mat: olive, title: 'МЫ В ЭФИРЕ?', line: 'КАНАЛ 03' },
      ]
      for (const { at: [x,y,z], s, mat, title, line } of models)
        monitor(group, { casing: mat, title, line, color: '#d3ec9f' }, x, y, z, s, true)
      for (const side of [-1, 1]) {
        piece(group, silver, .12 + side * .17, 2.27, -.12, .024, .67, .024).rotation.z = -side * .46
      }
    },
    noodles(group) {
      base(group, 1.62, .14, 1.52)
      const art = canvasTexture(1024, 256, ctx => {
        ctx.fillStyle = '#ba5034'
        ctx.fillRect(0, 0, 1024, 256)
        ctx.fillStyle = '#e99848'
        ctx.fillRect(0, 17, 1024, 5)
        ctx.fillRect(0, 226, 1024, 6)
        ctx.fillStyle = '#ffe4a0'
        ctx.textAlign = 'center'
        for (const x of [1024 / 6, 512, 1024 * 5 / 6]) {
          ctx.font = '900 56px system-ui, sans-serif'
          ctx.fillText('3 МИНУТЫ', x, 114, 215)
          ctx.font = '800 25px ui-monospace, monospace'
          ctx.fillText('ПОСЛЕ ЗАЛИВКИ', x, 170, 175)
        }
      })
      const cup = tint('#f6d29b')
      cup.map = art
      piece(group, cup, 0, .89, 0, .97, 1.52, .97, new T.CylinderGeometry(1, .72, 1, 40).rotateY(Math.PI))
      piece(group, cream, 0, 1.65, 0, 1, .094, 1, cylinder)
      piece(group, orange, 0, 1.705, 0, .91, .04, .91, cylinder)
      const lid = cover(group, 3, 0, 1.736, .02, 1.26)
      lid.rotation.x = -Math.PI / 2
      for (const side of [-1, 1]) {
        piece(group, cream, side * .09 + .24, 1.88, -.16, .046, 1.2, .042, soft).rotation.z = -.59
      }
    },
    floppy(group) {
      base(group, 2.55, .28, 1.2)
      const shape = new T.Shape()
      shape.moveTo(-1.13, .26)
      shape.lineTo(1.12, .26)
      shape.lineTo(1.12, 2.36)
      shape.lineTo(.89, 2.59)
      shape.lineTo(-1.13, 2.59)
      shape.closePath()
      const shell = new T.ExtrudeGeometry(shape, { depth: .24, bevelEnabled: true, bevelSize: .065, bevelThickness: .06, bevelSegments: 2 })
      piece(group, blue, 0, .06, -.15, 1, 1, 1, shell)
      piece(group, silver, .08, 2.237, .12, 1.37, .70, .092, soft)
      piece(group, ink, .375, 2.236, .177, .35, .49, .027, soft)
      piece(group, cream, 0, 1.12, .139, 1.89, 1.14, .060, soft)
      cover(group, 4, -.565, 1.10, .171, .61)
      label(group, 'СОХРАНИСЬ', '1.44 МБ', '#f0d788', '#493d3c', .31, 1.11, .174, 1.07, .58)
      for (const side of [-1,1]) piece(group, dark, side * .90, .53, .14, .17, .14, .048, soft)
    },
    disc(group) {
      base(group, 1.57, .48, .85)
      piece(group, dark, 0, 1.08, -.105, .29, 1.40, .25, soft)
      const ring = new T.RingGeometry(.20, 1.125, 64, 3)
      const pos = ring.getAttribute('position'), colors = []
      const sheen = new T.Color(), steel = new T.Color('#b5bdcb')
      for (let i = 0; i < pos.count; i++) {
        const angle = Math.atan2(pos.getY(i), pos.getX(i))
        sheen.setHSL((angle / (2 * Math.PI) + 1.19) % 1, .50, .61).lerp(steel, .24)
        colors.push(sheen.r, sheen.g, sheen.b)
      }
      ring.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      piece(group, new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, metalness: .23, roughness: .49 }),
        0, 1.64, .135, 1, 1, 1, ring)
      const tracks = new T.MeshBasicMaterial({ color: '#d6d5bd', side: T.DoubleSide, transparent: true, opacity: .46, depthWrite: false })
      for (const radius of [.28, .34, 1.06, 1.105]) piece(group, tracks, 0, 1.64, .137, 1, 1, 1, new T.RingGeometry(radius, radius + .008, 64))
      label(group, 'ВСЕ ДРАЙВЕРА', '2004 · CD-R', '#303848', '#ffe1a0', 0, .27, .432, 1.37, .32)
      cover(group, 1, -.5, .82, .147, .39)
    },
    club(group) {
      base(group, 2.69, .14, 1.21)
      piece(group, blue, 0, .64, .01, 2.60, .9, 1.12, soft)
      piece(group, browns, 0, 1.143, .01, 2.82, .12, 1.17, soft)
      for (const side of [-1,1]) {
        tower(group, side * 1.14, 1.49, .05)
        monitor(group, { casing: cream, title: side < 0 ? 'ПИНГ 999' : 'АФФТАР ЖЖОТ', line: 'ЛОКАЛЬНАЯ СЕТЬ', color: '#c4e79f' },
          side * .55, 1.59, -.035, .73)
        piece(group, olive, side * .54, 1.234, .401, .60, .12, .23, soft)
        piece(group, mustard, side * 1.28, 1.72, -.42, .075, 1.18, .085)
      }
      piece(group, cherry, 0, 2.30, .059, 2.81, .10, 1.17, soft)
      label(group, 'КЛУБ «ПИНГ 999»', '10 РУБ. / ЧАС', '#2c4052', '#f9daa0', 0, 2.115, .646, 2.40, .31)
      label(group, 'ЙА КРЕВЕДКО', 'ТЕХПОДДЕРЖКА', '#334961', '#e9b777', 0, .63, .577, 1.08, .33)
      cover(group, 2, -.93, .64, .58, .50)
      cover(group, 0, .93, .64, .58, .50)
    },
    payphone(group) {
      base(group, 1.07, .17, .73)
      piece(group, silver, 0, .89, -.158, .17, 1.56, .17, soft)
      piece(group, turquoise, 0, 1.67, .04, 1.07, 1.13, .56, soft)
      piece(group, ink, -.36, 1.69, .352, .17, .64, .12, soft)
      for (const y of [1.43, 1.93]) piece(group, ink, -.31, y, .399, .28, .17, .14, soft)
      const spiral = []
      for (let i=0; i<=68; i++) {
        const t = i / 68
        spiral.push(new T.Vector3(-.338 + .027 * Math.sin(i * .83) + t * .34, 1.43 - Math.sin(t * Math.PI) * .49 - t * .12, .421 + .026 * Math.cos(i * .83)))
      }
      group.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(spiral), 68, .014, 5, false), dark))
      keypad(group, .177, 1.653, .346, .151)
      label(group, 'МАМ, НЕ БЕРИ', 'ТРУБКУ!', '#2a423b', '#f3e5b3', .08, 2.02, .335, .81, .26)
    },
    cat(group) {
      base(group, 1.41, .33, .77)
      const pixels = [
        'X.......X', 'XX.....XX', 'XOOXXXOOX', 'XOOOOOOOX', 'XOXXOXXOX', 'XOOOOOOOX',
        'XOOXCXOOX', '.XOOOOOX.', '..XXXXX..',
      ]
      const size = .145
      const stamp = new T.Matrix4()
      for (const [letter, paint] of [['X', ink], ['O', orange], ['C', cream]] as const) {
        const patches = new T.InstancedMesh(cube, paint, pixels.join('').split(letter).length - 1)
        let next = 0
        for (let row = 0; row < pixels.length; row++) for (let col = 0; col < pixels[row].length; col++) {
          if (pixels[row][col] !== letter) continue
          stamp.makeScale(size, size, .37).setPosition((col - 4) * size, .48 + (8 - row) * size, .023)
          patches.setMatrixAt(next++, stamp)
        }
        patches.computeBoundingSphere()
        group.add(patches)
      }
      label(group, 'ПРЕВЕД', 'КОТ В СЕТИ', '#434451', '#ffe7b0', 0, .171, .394, 1.25, .24)
    },
    tapes(group) {
      crate(group, 0, .25, 0, 1.14, .50)
      for (let index = 0; index < 3; index++) {
        const c = new T.Group()
        c.position.set((index - 1) * .065, .57 + index * .15, 0)
        c.rotation.y = Math.sin(index * 3.8) * .19
        group.add(c)
        piece(c, index === 1 ? blue : dark, 0, 0, 0, 1.02, .147, .61, soft)
        const top = label(c, 'SIDE Б', 'ЭФИР 04:17', '#b9765d', '#fbebc5', 0, .077, 0, .89, .52)
        top.rotation.x = -Math.PI / 2
        for (const side of [-1,1]) piece(c, silver, side * .205, .085, .057, .093, .015, .093, cylinder)
      }
    },
    portable(group) {
      base(group, 1.70, .25, .91)
      piece(group, mustard, 0, 1.57, -.01, 1.49, 2.69, .65, soft)
      piece(group, cream, 0, 2.02, .317, 1.24, 1.13, .12, soft)
      lcd(group, { title: '0%', line: 'БАТАРЕЙКИ СЕЛИ', background: '#9eae76', color: '#303b35' }, 0, 2.03, .392, 1.05, .86)
      piece(group, dark, -.360, 1.10, .325, .14, .37, .13, soft)
      piece(group, dark, -.360, 1.10, .329, .37, .14, .14, soft)
      for (const [i, clr] of [cherry, blue].entries())
        piece(group, clr, .23 + i * .255, 1.11 + i * .093, .358, .12, .105, .12, cylinder).rotation.x = Math.PI / 2
      label(group, 'КАРМАН-64', '', '#715146', '#fff0bd', 0, .58, .327, .96, .24)
    },
    modem(group) {
      crate(group, 0, .31, 0, 1.31, .62)
      piece(group, olive, 0, .96, 0, 1.55, .53, .85, soft)
      label(group, '56K', 'ИНТЕРНЕТ ПОСЛЕ 23:00', '#263c3c', '#d2e7b5', 0, .932, .441, 1.33, .31)
      for (let i = 0; i < 5; i++) oscillators.push({
        light: piece(group, glow, -.40 + i * .2, 1.13, .425, .060, .040, .028), bias: i * 1.37,
      })
      piece(group, dark, -.53, 1.42, -.24, .047, .47, .049, soft).rotation.z = -.14
    },
    magazines(group) {
      piece(group, cherry, 0, .79, 0, 1.19, 1.53, .54, soft)
      piece(group, dark, 0, .82, .27, 1.09, 1.10, .058, soft)
      for (let i=0; i<6; i++) cover(group, i, (i % 3 - 1) * .333, .64 + (i < 3 ? .365 : 0), .31, .312)
      label(group, 'СВЕЖИЙ НОМЕР', '2005', '#552e31', '#ffe8b1', 0, 1.40, .284, 1.11, .21)
    },
    diskettes(group) {
      crate(group, 0, .27, 0, 1.23, .54)
      for (let i = 0; i < 7; i++) {
        const d = piece(group, [ink, cherry, blue][i % 3], (i % 3 - 1) * .29, .625 + i * .027, .011,
          .46, .06, .43, soft)
        d.rotation.y = Math.sin(i * 3.4) * .31
      }
      label(group, 'ОЧЕНЬ ВАЖНО', 'НОВАЯ ПАПКА (7)', '#55473c', '#f4dfb6', 0, .296, .419, 1.03, .33)
    },
  }

  const finds: YardFind[] = []
  const softShadow = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  for (const site of sites) {
    const at = placement(site, collision)
    if (!at) continue
    const [x, z] = at
    const item = new T.Group()
    item.position.set(x, 0, z)
    item.rotation.y = site.yaw
    item.name = site.title
    item.userData = { theme: site.theme, radius: site.radius }
    root.add(item)
    finds.push({ id: site.theme, title: site.title, at })
    piece(item, shadow, .14, .059, -.11, site.radius * 2.9, 1, site.radius * 2.32, softShadow)
    builds[site.theme](item)
    collision.circle(x, z, site.radius * .85, site.height)
  }

  let lastFrame = -1
  function update(seconds: number) {
    const frame = Math.floor(seconds * 2.5)
    if (frame === lastFrame) return
    lastFrame = frame
    for (const { light, bias } of oscillators) light.material = Math.sin(frame * .65 + bias) > -.18 ? glow : halo
    for (const { texture, display, offset } of screens) {
      const ctx = (texture.image as HTMLCanvasElement).getContext('2d')!
      ctx.fillStyle = display.background
      ctx.fillRect(0, 0, 320, 220)
      ctx.fillStyle = '#83998436'
      for (let y = frame % 3; y < 220; y += 6) ctx.fillRect(0, y, 320, 1)
      ctx.fillStyle = display.color
      ctx.font = 'bold 28px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(display.title, 160 + Math.sin(frame * .022 + offset) * 47,
        107 + Math.cos(frame * .04 + offset) * 49, 200)
      ctx.font = 'bold 12px ui-monospace, monospace'
      ctx.fillText(display.line, 160, 197, 194)
      texture.needsUpdate = true
    }
  }
  return { finds, update }
}
