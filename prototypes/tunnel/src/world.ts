import * as T from 'three'

type Surface = 'concrete' | 'asphalt' | 'metal'
export type Obstacle = { left: number; right: number; front: number; back: number }
type Poster = { title: string; subtitle: string; detail: string; color: string; ink: string }

function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function canvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function surface(kind: Surface, repeatX: number, repeatY: number) {
  const map = canvasTexture(256, 256, (context) => {
    const random = randomGenerator(731)
    context.fillStyle = { concrete: '#676961', asphalt: '#363a3a', metal: '#49534b' }[kind]
    context.fillRect(0, 0, 256, 256)
    if (kind === 'concrete') {
      for (let y = 0; y < 256; y += 64) {
        context.fillStyle = '#232a2258'
        context.fillRect(0, y, 256, 2)
        context.fillStyle = '#beb7a32c'
        context.fillRect(0, y + 2, 256, 2)
        for (let x = 16; x < 256; x += 80) {
          context.fillStyle = '#222b2572'
          context.fillRect(x + (y % 120), y + 29, 3, 3)
        }
      }
      for (let index = 0; index < 90; index++) {
        context.fillStyle = index % 3 === 0 ? '#bdb18d1a' : '#282f2620'
        context.fillRect(random() * 256, random() * 256, 3 + random() * 22, 4 + random() * 44)
      }
    }
    for (let index = 0; index < 19000; index++) {
      const x = random() * 256
      const y = random() * 256
      const opacity = random() * (kind === 'metal' ? 0.11 : 0.22)
      context.fillStyle = random() > 0.54 ? `rgba(232,199,180,${opacity})` : `rgba(15,12,30,${opacity})`
      context.fillRect(x, y, 1 + random() * 3, 1 + random() * 3)
    }
    if (kind === 'metal') {
      context.strokeStyle = '#b5a19c4a'
      for (let y = 0; y < 256; y += 32) {
        context.beginPath()
        context.moveTo(0, y)
        context.lineTo(256, y + 1)
        context.stroke()
      }
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(repeatX, repeatY)
  return new T.MeshStandardMaterial({ map, roughness: kind === 'asphalt' ? 0.67 : 0.91 })
}

function printed(poster: Poster) {
  return canvasTexture(256, 360, (context) => {
    const random = randomGenerator(46)
    context.fillStyle = poster.color
    context.fillRect(0, 0, 256, 360)
    context.strokeStyle = poster.ink
    context.lineWidth = 3
    context.strokeRect(11, 11, 234, 338)
    context.fillStyle = poster.ink
    context.font = 'bold 17px monospace'
    context.fillText(poster.subtitle, 24, 43, 208)
    context.font = '950 56px Arial'
    context.fillText(poster.title, 22, 113, 208)
    for (let index = 0; index < 26; index++) {
      const height = 10 + Math.sin(index * 0.61) ** 2 * 92 + random() * 18
      context.fillRect(25 + index * 8, 218 - height / 2, 3, height)
    }
    context.font = 'bold 16px monospace'
    context.fillText(poster.detail, 24, 321, 208)
    for (let index = 0; index < 3800; index++) {
      context.fillStyle = index % 2 ? '#eecca725' : '#2c17243a'
      context.fillRect(random() * 256, random() * 360, random() * 3 + 1, 1.5)
    }
  })
}

function point(color: number, brightness: number, distance: number, x: number, y: number, z: number) {
  const light = new T.PointLight(color, brightness, distance, 2)
  light.position.set(x, y, z)
  return light
}

function label(text: string, color = '#ffb084', background = '#2c1724') {
  const map = canvasTexture(512, 128, (context) => {
    context.fillStyle = background
    context.fillRect(0, 0, 512, 128)
    context.strokeStyle = color
    context.lineWidth = 4
    context.strokeRect(10, 10, 492, 108)
    context.fillStyle = color
    context.font = '900 64px Arial'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, 256, 65, 445)
  })
  return new T.MeshBasicMaterial({ map })
}

const box = new T.BoxGeometry(1, 1, 1)
const sphere = new T.IcosahedronGeometry(1, 1)
const tube = new T.CylinderGeometry(1, 1, 1, 10)
const flat = new T.PlaneGeometry(1, 1)

export function makeWorld() {
  const scene = new T.Scene()
  scene.background = new T.Color('#282e2c')
  scene.fog = new T.FogExp2('#303632', 0.038)
  scene.add(new T.HemisphereLight('#b4bdae', '#30352d', 1.16))
  const moon = new T.DirectionalLight('#9dadca', 0.79)
  moon.position.set(-5, 12, 7)
  scene.add(moon)

  const obstacles: Obstacle[] = []
  const charcoal = surface('concrete', 3.7, 1.7)
  charcoal.color.set('#535954')
  const asphalt = surface('asphalt', 6, 5)
  const concrete = surface('concrete', 4, 4)
  const metal = surface('metal', 1, 2)
  const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.87 })
  const glow = (color: string) => new T.MeshBasicMaterial({ color })
  const dark = paint('#2c302c')
  const black = paint('#181c19')
  const trim = paint('#464b42')
  const stone = paint('#74766d')
  const wood = paint('#403d35')
  const steel = paint('#777f7a')
  const pastel = paint('#c08368')
  const warmGlow = glow('#ffc094')
  const redGlow = glow('#fa6180')
  const hotRed = glow('#ff413c')
  const greenGlow = glow('#8cebaf')
  const goldGlow = glow('#ffab52')
  const shirt = paint('#4d554d')
  const skin = paint('#bf886e')

  function cube(parent: T.Object3D, material: T.Material, width: number, height: number, depth: number, x: number, y: number, z: number) {
    const mesh = new T.Mesh(box, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    parent.add(mesh)
    return mesh
  }

  function solid(material: T.Material, width: number, height: number, depth: number, x: number, y: number, z: number) {
    const prop = cube(scene, material, width, height, depth, x, y, z)
    obstacles.push({ left: x - width / 2, right: x + width / 2, front: z - depth / 2, back: z + depth / 2 })
    return prop
  }

  function panel(parent: T.Object3D, material: T.Material, width: number, height: number, x: number, y: number, z: number, rotation = 0) {
    const mesh = new T.Mesh(flat, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, 1)
    mesh.rotation.y = rotation
    parent.add(mesh)
    return mesh
  }

  function pipe(parent: T.Object3D, material: T.Material, radius: number, length: number, x: number, y: number, z: number, rotateX = 0, rotateZ = 0) {
    const mesh = new T.Mesh(tube, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(radius, length, radius)
    mesh.rotation.set(rotateX, 0, rotateZ)
    parent.add(mesh)
    return mesh
  }

  function poster(content: Poster, width: number, x: number, y: number, z: number, angle = 0) {
    const material = new T.MeshStandardMaterial({ map: printed(content), roughness: 1 })
    return panel(scene, material, width, width * 1.4, x, y, z, angle)
  }

  const stairTop = 7.8
  const stairBottom = 2.64
  const steps = 15
  const rise = 0.14
  const surfaceY = steps * rise
  const tread = (stairTop - stairBottom) / steps

  function floorHeight(z: number) {
    return T.MathUtils.clamp((z - stairBottom) / (stairTop - stairBottom), 0, 1) * surfaceY
  }

  function outsideWalkway(x: number, z: number) {
    if (z > 13.1 || Math.abs(x) > 5.7) return true
    return z > stairBottom && z < stairTop && Math.abs(x) > 1.23
  }

  function floorPlate(material: T.Material, width: number, depth: number, x: number, y: number, z: number) {
    const mesh = panel(scene, material, width, depth, x, y, z)
    mesh.rotation.x = -Math.PI / 2
  }

  floorPlate(asphalt, 26, 8, 0, surfaceY, 11.8)
  floorPlate(concrete, 11.2, 11.2, 0, 0.015, -3.25)
  const berm = paint('#484d39')
  const exConcrete = surface('concrete', 2.1, 1.6)
  const paleWall = paint('#615e4f')
  for (const side of [-1, 1]) {
    cube(scene, berm, 10, 0.75, 12.0, side * 6.44, surfaceY - 0.39, 2.65)
    const shoulder = cube(scene, berm, 9.5, 0.82, 6.7, side * 5.9, surfaceY - 0.04, -0.15)
    shoulder.rotation.x = -0.128
    cube(scene, exConcrete, 0.24, 2.51, 5.17, side * 1.42, 1.254, 5.22)
    cube(scene, stone, 0.34, 0.095, 5.22, side * 1.42, 2.51, 5.23)
    pipe(scene, steel, 0.028, 5.28, side * 1.25, 1.55, 5.24, Math.PI / 2 - 0.387)
    for (const z of [3.3, 4.36, 5.42, 6.48]) {
      pipe(scene, trim, 0.023, 0.7, side * 1.25, floorHeight(z) + 0.48, z)
    }
  }
  for (let index = 0; index < steps; index++) {
    const top = rise * (index + 1)
    const z = stairBottom + (index + 0.5) * tread
    cube(scene, exConcrete, 2.68, 0.23, tread + 0.02, 0, top - 0.115, z)
    cube(scene, stone, 2.66, 0.022, 0.035, 0, top + 0.009, z - tread * 0.42)
  }
  cube(scene, exConcrete, 2.67, 0.11, 0.37, 0, -0.052, 2.48)
  cube(scene, exConcrete, 3.05, 0.38, 2.32, 0, 2.99, 3.18)
  cube(scene, berm, 3.14, 0.08, 2.38, 0, 3.222, 3.18)
  cube(scene, exConcrete, 0.29, 2.76, 2.18, -1.45, 1.39, 3.31)
  cube(scene, exConcrete, 0.29, 2.76, 2.18, 1.45, 1.39, 3.31)
  panel(scene, label('TUNNEL', '#e6c674', '#272d26'), 1.8, 0.45, 0, 2.92, 4.347)
  cube(scene, warmGlow, 0.74, 0.048, 0.13, 0, 2.77, 4.12)
  scene.add(point(0xffbb73, 23, 8, 0.06, 2.66, 4.38))

  for (const x of [-6.75, -3.9, 4.25, 7.15]) {
    const post = x < 0 ? -0.55 : -1.9
    pipe(scene, wood, 0.11, 3.85, x, surfaceY + 1.9, post)
    const crown = new T.Mesh(sphere, berm)
    crown.position.set(x, surfaceY + 3.93, post)
    crown.scale.set(1.28, 1.65, 1.22)
    scene.add(crown)
  }
  cube(scene, paleWall, 13, 9.3, 0.68, -6, surfaceY + 4.65, -10.2)
  cube(scene, trim, 11.9, 0.17, 0.72, -6, surfaceY + 5.2, -9.8)
  for (const x of [-10.7, -8.7, -6.7, -4.7, -2.7, -0.7]) {
    for (const y of [surfaceY + 2.2, surfaceY + 4.1, surfaceY + 6.2]) {
      cube(scene, trim, 0.8, 1.15, 0.09, x, y, -9.81)
      if (Math.round(Math.abs(x) + y) % 3 === 0) {
        cube(scene, glow('#8c7753'), 0.53, 0.82, 0.095, x, y, -9.739)
      }
    }
  }
  pipe(scene, dark, 0.065, 3.9, 3.35, surfaceY + 1.95, 8.4)
  cube(scene, dark, 0.74, 0.13, 0.33, 3.07, surfaceY + 3.83, 8.4)
  cube(scene, warmGlow, 0.36, 0.04, 0.22, 2.94, surfaceY + 3.74, 8.4)
  scene.add(point(0xf1bd68, 48, 13, 2.94, surfaceY + 3.68, 8.4))

  cube(scene, dark, 11.2, 0.22, 11.4, 0, 2.96, -3.25)
  solid(charcoal, 0.34, 3.0, 11.4, -5.64, 1.5, -3.25)
  solid(charcoal, 0.34, 3.0, 11.4, 5.64, 1.5, -3.25)
  solid(charcoal, 11.4, 3.0, 0.4, 0, 1.5, -8.9)
  solid(charcoal, 4.7, 3.0, 0.4, -3.22, 1.5, 2.33)
  solid(charcoal, 4.7, 3.0, 0.4, 3.22, 1.5, 2.33)
  cube(scene, exConcrete, 2.24, 0.18, 0.23, 0, 2.45, 2.52)
  for (const x of [-0.9, 0.9]) cube(scene, stone, 0.13, 2.43, 0.21, x, 1.21, 2.52)
  cube(scene, steel, 1.78, 0.062, 0.31, 0, 0.04, 2.5)
  for (const x of [-1.23, 1.23]) solid(charcoal, 0.27, 2.85, 1.03, x, 1.425, 1.63)

  const door = new T.Group()
  door.position.set(-0.86, 0, 2.33)
  scene.add(door)
  cube(door, metal, 1.68, 2.28, 0.19, 0.84, 1.16, 0)
  for (const y of [0.29, 0.69, 1.51, 1.95]) {
    cube(door, trim, 1.61, 0.064, 0.24, 0.84, y, 0)
  }
  for (const y of [0.45, 1.8]) pipe(door, steel, 0.061, 0.32, 0.139, y, 0.12)
  const handWheel = new T.Mesh(new T.TorusGeometry(0.17, 0.022, 8, 20), steel)
  handWheel.position.set(1.36, 1.12, 0.153)
  door.add(handWheel)
  cube(door, steel, 0.019, 0.31, 0.024, 1.36, 1.12, 0.155)
  cube(door, steel, 0.31, 0.019, 0.024, 1.36, 1.12, 0.155)
  panel(door, label('ВХОД', '#ded0b8', '#323831'), 0.65, 0.1625, 0.82, 1.76, 0.104)
  poster({ title: 'ТЕХНО', subtitle: 'ЗВЕРИНСКАЯ УЛИЦА', detail: 'ПЕТЕРБУРГ / НОЧЬ', color: '#d1cbbb', ink: '#303432' },
    0.45, -0.47, 1.64, 2.46).rotation.z = -0.07

  const redPipe = paint('#c53d36')
  const litRed = glow('#c64141')
  for (const z of [-7.5, -3.45, 0.65]) {
    cube(scene, dark, 11.1, 0.19, 0.26, 0, 2.76, z)
    cube(scene, dark, 0.92, 0.095, 0.18, 3.7, 2.64, z)
    cube(scene, warmGlow, 0.75, 0.027, 0.074, 3.7, 2.585, z)
  }
  pipe(scene, redPipe, 0.172, 10.65, -1.07, 2.53, -3.23, Math.PI / 2)
  pipe(scene, metal, 0.247, 9.85, -4.8, 2.49, -3.6, Math.PI / 2)
  for (const z of [-7.31, -5.41, -3.51, -1.61, 0.29, 1.83]) {
    pipe(scene, redPipe, 0.21, 0.085, -1.07, 2.53, z, Math.PI / 2)
    cube(scene, trim, 0.075, 0.135, 0.075, -1.07, 2.76, z)
    if (z < 1) pipe(scene, steel, 0.265, 0.063, -4.8, 2.49, z, Math.PI / 2)
  }
  cube(scene, metal, 0.31, 0.35, 0.13, -2.6, 1.29, 2.109)
  cube(scene, litRed, 0.04, 0.04, 0.021, -2.57, 1.35, 2.033)
  scene.add(point(0xa6a772, 23, 10, 3.49, 2.61, -0.1))
  scene.add(point(0x8cba9c, 23, 11, 3.52, 2.57, -5.95))
  scene.add(point(0xe37058, 35, 12, -1.14, 2.45, -4.6))
  scene.add(point(0xe5a351, 15, 9, -3.92, 2.34, 1.05))
  scene.add(point(0xb0c77d, 17, 9, 0.43, 2.41, 0.84))
  panel(scene, label('TUNNEL', '#d8bd72', '#272d26'), 2.14, 0.535, 0, 2.17, -8.691)
  panel(scene, label('ВЫХОД', '#e1dbb1', '#405744'), 0.86, 0.215, 0, 2.60, 2.122, Math.PI)
  poster({ title: 'TUNNEL', subtitle: 'НОЧНАЯ ВЕЧЕРИНКА', detail: 'ТЕХНО / ПЕТЕРБУРГ', color: '#daceaf', ink: '#363d33' },
    0.61, -5.459, 1.62, -1.8, Math.PI / 2).rotation.z = -0.03
  poster({ title: 'ЗВУК', subtitle: 'ТАНЦПОЛ', detail: 'ПЕТЕРБУРГ / 1994', color: '#a9ac8d', ink: '#333a31' },
    0.51, 5.459, 1.62, -0.07, -Math.PI / 2).rotation.z = 0.04

  // The chamber layout is compressed. Fixtures follow period accounts and the surviving bunker shell.
  solid(dark, 0.82, 0.99, 2.86, -5.03, 0.5, -4.29)
  cube(scene, steel, 0.96, 0.064, 2.99, -5.01, 1.018, -4.29)
  for (const z of [-5.31, -4.34, -3.39]) {
    pipe(scene, trim, 0.038, 0.48, -3.94, 0.26, z)
    pipe(scene, dark, 0.21, 0.045, -3.94, 0.522, z)
  }
  const reservoir = paint('#465249')
  pipe(scene, reservoir, 0.61, 2.09, 4.85, 1.06, -2.73)
  for (const y of [0.32, 1.07, 1.69]) pipe(scene, steel, 0.63, 0.065, 4.85, y, -2.73)
  pipe(scene, metal, 0.115, 0.62, 4.85, 2.27, -2.73)
  obstacles.push({ left: 4.25, right: 5.5, front: -3.38, back: -2.1 })
  panel(scene, label('СЛУЖЕБНАЯ', '#cfc7a5', '#3d473c'), 0.7, 0.175, -2.29, 1.74, 2.115, Math.PI)

  const cage = paint('#767d75')
  const cageZ = (x: number) => -5.15 - 0.2 * (x - 1.67) ** 2
  for (const x of [0.13, 1.67, 3.21]) pipe(scene, cage, 0.031, 1.27, x, 2.15, cageZ(x))
  for (const y of [1.52, 1.98, 2.8]) {
    const points = Array.from({ length: 17 }, (_, index) => {
      const x = 0.13 + 3.08 * index / 16
      return new T.Vector3(x, y, cageZ(x))
    })
    scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 24, 0.022, 6, false), cage))
  }
  for (let x = 0.28; x < 3.15; x += 0.17) {
    pipe(scene, cage, 0.017, 1.24, x, 2.15, cageZ(x))
  }

  const lightbox = new T.Shape()
  lightbox.moveTo(-0.34, -0.42)
  lightbox.lineTo(0.35, -0.42)
  lightbox.lineTo(0.04, 0.45)
  lightbox.closePath()
  const triangle = new T.Mesh(new T.ShapeGeometry(lightbox), glow('#9abb8e'))
  triangle.position.set(-5.08, 1.64, -6.36)
  triangle.rotation.y = 0.91
  scene.add(triangle, point(0xa5cb90, 6, 3.5, -4.98, 1.67, -6.23))

  const soundSources: T.Vector3[] = []
  const speakerIndicators: T.Mesh<T.BoxGeometry, T.Material>[] = []
  for (const x of [-3.15, 3.15]) {
    const z = -7.97
    solid(black, 1.18, 2.19, 0.74, x, 1.095, z)
    cube(scene, black, 0.94, 0.47, 0.63, x, 2.425, z)
    cube(scene, trim, 0.72, 0.28, 0.033, x, 2.425, z + 0.325)
    for (const y of [0.63, 1.32]) {
      pipe(scene, dark, 0.42, 0.028, x, y, z + 0.381, Math.PI / 2)
      pipe(scene, trim, 0.31, 0.032, x, y, z + 0.41, Math.PI / 2)
      pipe(scene, black, 0.17, 0.04, x, y, z + 0.435, Math.PI / 2)
    }
    cube(scene, trim, 0.64, 0.29, 0.038, x, 1.92, z + 0.39)
    cube(scene, black, 0.38, 0.13, 0.05, x, 1.92, z + 0.42)
    const indicator = cube(scene, x < 0 ? greenGlow : hotRed, 0.05, 0.05, 0.05, x + 0.44, 2.04, z + 0.42)
    speakerIndicators.push(indicator)
    soundSources.push(new T.Vector3(x, 1.35, z + 0.43))
  }

  obstacles.push({ left: 0.31, right: 3.08, front: -6.4, back: -5.4 })
  const smokedGlass = new T.MeshStandardMaterial({ color: '#375047', roughness: 0.22, metalness: 0.45, transparent: true, opacity: 0.72 })
  for (const x of [0.39, 3.01]) {
    for (const z of [-6.31, -5.49]) pipe(scene, steel, 0.045, 1.03, x, 0.515, z)
  }
  cube(scene, smokedGlass, 2.82, 0.072, 1.05, 1.7, 1.05, -5.9)
  cube(scene, steel, 2.58, 0.036, 0.045, 1.7, 1.02, -5.38)
  const mixer = new T.Vector3(1.62, 1.18, -5.54)
  cube(scene, steel, 0.67, 0.15, 0.62, 1.62, 1.13, -5.83)
  cube(scene, black, 0.59, 0.026, 0.55, 1.62, 1.222, -5.83)
  for (let i = 0; i < 6; i++) {
    const x = 1.39 + 0.09 * i
    pipe(scene, trim, 0.026, 0.034, x, 1.251, -5.99)
    pipe(scene, stone, 0.023, 0.028, x, 1.25, -5.9)
    cube(scene, steel, 0.012, 0.015, 0.116, x, 1.25, -5.76)
    cube(scene, i % 2 ? trim : pastel, 0.045, 0.023, 0.026, x, 1.266, -5.77 + 0.022 * (i % 3))
  }
  const mixerLed = cube(scene, hotRed, 0.038, 0.03, 0.054, 1.88, 1.255, -5.637)
  cube(scene, greenGlow, 0.038, 0.03, 0.054, 1.77, 1.255, -5.637)
  const records: T.Mesh[] = []
  for (const x of [0.72, 2.52]) {
    cube(scene, steel, 0.76, 0.11, 0.69, x, 1.12, -5.87)
    const disc = pipe(scene, black, 0.284, 0.028, x - 0.046, 1.186, -5.86)
    const stripe = new T.Mesh(new T.BoxGeometry(0.039, 0.018, 0.19), pastel)
    stripe.position.set(0.104, 0.51, 0.04)
    stripe.scale.y = 1
    disc.add(stripe)
    pipe(scene, x < 1 ? goldGlow : redGlow, 0.068, 0.018, x - 0.046, 1.207, -5.86)
    pipe(scene, steel, 0.014, 0.34, x + 0.19, 1.206, -5.82, Math.PI / 2)
    records.push(disc)
  }

  const dj = new T.Group()
  dj.position.set(3.61, 0, -5.6)
  dj.rotation.y = -0.16
  scene.add(dj)
  for (const x of [-0.15, 0.15]) {
    cube(dj, dark, 0.19, 0.79, 0.22, x, 0.48, 0)
    cube(dj, black, 0.24, 0.16, 0.33, x, 0.08, 0.064)
  }
  cube(dj, shirt, 0.61, 0.54, 0.31, 0, 1.13, 0)
  for (const x of [-0.36, 0.36]) {
    cube(dj, shirt, 0.16, 0.28, 0.21, x, 1.19, 0).rotation.z = x > 0 ? 0.1 : -0.1
    cube(dj, skin, 0.13, 0.31, 0.16, x, 0.92, 0.01)
  }
  const head = new T.Mesh(sphere, skin)
  head.position.set(0, 1.58, 0)
  head.scale.set(0.158, 0.202, 0.161)
  dj.add(head)
  const hair = new T.Mesh(sphere, black)
  hair.position.set(0, 1.682, -0.026)
  hair.scale.set(0.166, 0.126, 0.165)
  dj.add(hair)
  for (const x of [-0.149, 0.149]) {
    cube(dj, black, 0.085, 0.13, 0.124, x, 1.54, -0.012)
  }
  obstacles.push({ left: 3.26, right: 3.95, front: -5.81, back: -5.36 })

  solid(black, 1.04, 0.48, 0.69, -3.74, 0.25, 1.32)
  cube(scene, trim, 1.1, 0.1, 0.72, -3.74, 0.52, 1.32)
  for (const x of [-4.24, -3.24]) cube(scene, steel, 0.06, 0.51, 0.74, x, 0.27, 1.32)
  cube(scene, steel, 0.33, 0.08, 0.025, -3.74, 0.34, 0.96)
  panel(scene, label('КАБЕЛИ', '#d9a58b', '#342632'), 0.84, 0.21, -3.74, 0.72, 1.68, Math.PI)
  const spare = new T.Mesh(new T.TorusGeometry(0.16, 0.027, 7, 20), goldGlow)
  spare.position.set(-3.74, 0.59, 1.32)
  spare.rotation.x = -Math.PI / 2
  scene.add(spare)
  const barrel = paint('#454a3e')
  for (const [x, z] of [[-4.7, -4.8], [4.65, -1.2], [-4.75, 0.55]]) {
    pipe(scene, barrel, 0.36, 0.82, x, 0.42, z)
    for (const y of [0.12, 0.72, 0.83]) pipe(scene, trim, 0.37, 0.037, x, y, z)
    obstacles.push({ left: x - 0.34, right: x + 0.34, front: z - 0.34, back: z + 0.34 })
  }
  for (const x of [-4.77, -2.69]) {
    solid(charcoal, 0.14, 2.73, 0.83, x, 1.365, 1.67)
  }
  cube(scene, charcoal, 2.24, 0.19, 0.82, -3.73, 2.635, 1.67)
  cube(scene, warmGlow, 0.47, 0.045, 0.07, -3.74, 2.52, 1.37)
  const fixedCable = new T.Mesh(new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(1.9, 1.235, -5.63),
      new T.Vector3(2.1, 1.19, -5.42),
      new T.Vector3(2.57, 1.125, -5.45),
    ]), 14, 0.018, 6, false,
  ), goldGlow)
  fixedCable.visible = false
  scene.add(fixedCable)

  const beacon = new T.Group()
  const jewel = new T.Mesh(new T.OctahedronGeometry(0.072), goldGlow)
  beacon.add(jewel)
  scene.add(beacon)

  return {
    scene, obstacles, door, beacon, dj, mixer, spare, fixedCable, soundSources, records, floorHeight, outsideWalkway,
    repairAudio(connected: boolean, playing: boolean) {
      mixerLed.material = connected ? greenGlow : hotRed
      speakerIndicators[1].material = playing ? greenGlow : hotRed
    },
  }
}
