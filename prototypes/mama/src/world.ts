import * as T from 'three'

type Surface = 'brick' | 'concrete' | 'asphalt' | 'metal'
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
    context.fillStyle = { brick: '#453038', concrete: '#655359', asphalt: '#3b3842', metal: '#44504d' }[kind]
    context.fillRect(0, 0, 256, 256)
    if (kind === 'brick') {
      const colors = ['#8a4844', '#77433d', '#91594d', '#8b4645', '#643c40', '#9d564b', '#824a46']
      for (let row = 0; row < 8; row++) {
        for (let col = -1; col < 4; col++) {
          const x = col * 64 + (row % 2) * 32
          const y = row * 32
          context.fillStyle = colors[Math.floor(random() * colors.length)]
          context.fillRect(x + 2, y + 2, 60, 29)
          context.fillStyle = '#ffb88f35'
          context.fillRect(x + 2, y + 2, 60, 2)
          context.fillStyle = '#0604102f'
          context.fillRect(x + 2, y + 28, 60, 3)
        }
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
  scene.background = new T.Color('#282539')
  scene.fog = new T.FogExp2('#342739', 0.038)
  scene.add(new T.HemisphereLight('#c0abc6', '#493449', 1.38))
  const moon = new T.DirectionalLight('#97a2db', 1.0)
  moon.position.set(-5, 12, 7)
  scene.add(moon)

  const obstacles: Obstacle[] = []
  const brick = surface('brick', 4, 2)
  const facade = surface('brick', 4, 3)
  const asphalt = surface('asphalt', 6, 5)
  const concrete = surface('concrete', 4, 4)
  const metal = surface('metal', 1, 2)
  const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.87 })
  const glow = (color: string) => new T.MeshBasicMaterial({ color })
  const dark = paint('#2c232f')
  const black = paint('#1e1b24')
  const trim = paint('#4b3947')
  const stone = paint('#6e6267')
  const wood = paint('#60423c')
  const steel = paint('#747785')
  const pastel = paint('#c08368')
  const warmGlow = glow('#ffc094')
  const redGlow = glow('#fa6180')
  const hotRed = glow('#ff413c')
  const greenGlow = glow('#8cebaf')
  const goldGlow = glow('#ffab52')
  const glass = paint('#514b65')
  const shirt = paint('#764240')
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

  const floor = panel(scene, asphalt, 11.7, 11, 0, 0, 7.65)
  floor.rotation.x = -Math.PI / 2
  const clubFloor = panel(scene, concrete, 11.2, 11.2, 0, 0.015, -3.25)
  clubFloor.rotation.x = -Math.PI / 2
  cube(scene, dark, 11.2, 0.22, 11.4, 0, 3.67, -3.25)
  solid(brick, 0.34, 6.5, 22, -5.64, 3.25, 1.7)
  solid(brick, 0.34, 6.5, 22, 5.64, 3.25, 1.7)
  solid(brick, 11.4, 4, 0.4, 0, 2, -8.9)
  solid(dark, 11.4, 4, 0.35, 0, 2, 11.65)
  solid(facade, 4.7, 7.2, 0.55, -3.22, 3.6, 2.3)
  solid(facade, 4.7, 7.2, 0.55, 3.22, 3.6, 2.3)
  cube(scene, facade, 1.76, 4.8, 0.55, 0, 4.8, 2.3)
  cube(scene, stone, 2.24, 0.18, 0.22, 0, 2.46, 2.66)
  cube(scene, stone, 0.16, 2.46, 0.22, -0.92, 1.2, 2.66)
  cube(scene, stone, 0.16, 2.46, 0.22, 0.92, 1.2, 2.66)
  cube(scene, stone, 2, 0.075, 0.42, 0, 0.04, 2.52)
  panel(scene, label('МАМА'), 1.75, 0.438, 0, 2.94, 2.614)
  cube(scene, warmGlow, 1.42, 0.048, 0.14, 0, 2.669, 2.714)
  scene.add(point(0xff996a, 36, 12, 0.15, 2.87, 4.09))
  scene.add(point(0xbd88db, 32, 15, -3.65, 4.1, 7.5))

  const door = new T.Group()
  door.position.set(-0.86, 0, 2.33)
  scene.add(door)
  cube(door, metal, 1.68, 2.28, 0.11, 0.84, 1.16, 0)
  for (const y of [0.42, 1.72, 2.2]) cube(door, dark, 1.59, 0.05, 0.135, 0.84, y, 0)
  cube(door, steel, 0.21, 0.06, 0.11, 1.38, 1.14, 0.09)
  cube(door, dark, 0.12, 0.22, 0.04, 1.39, 1.14, 0.075)
  cube(door, steel, 0.21, 0.06, 0.11, 1.38, 1.14, 0.115)
  cube(door, stone, 1.16, 0.37, 0.035, 0.81, 1.73, 0.063)
  panel(door, label('ВХОД', '#ded0b8', '#292632'), 1.07, 0.2675, 0.81, 1.73, 0.084)

  for (const x of [-4.35, -2, 2, 4.35]) {
    for (const y of [3.98, 5.87]) {
      cube(scene, dark, 1.38, 1.58, 0.15, x, y, 2.64)
      cube(scene, glass, 1.18, 1.39, 0.16, x, y, 2.69)
      cube(scene, stone, 1.52, 0.08, 0.22, x, y - 0.79, 2.75)
      cube(scene, trim, 0.055, 1.43, 0.2, x, y, 2.72)
      cube(scene, trim, 1.16, 0.075, 0.2, x, y + 0.27, 2.72)
    }
  }

  for (const side of [-1, 1]) {
    const x = side * 5.38
    pipe(scene, dark, 0.08, 7.35, x, 3.43, 6.9, Math.PI / 2)
    for (const z of [4.4, 7.9, 10.5]) {
      pipe(scene, metal, 0.11, 0.14, x, 3.43, z, Math.PI / 2)
    }
    pipe(scene, metal, 0.093, 4.34, side * 4.87, 2.19, 2.7)
    for (const y of [0.46, 1.64, 2.95, 4.05]) {
      pipe(scene, dark, 0.125, 0.1, side * 4.87, y, 2.7)
    }
  }
  solid(dark, 1.05, 0.79, 0.78, 4.69, 0.42, 5.28)
  cube(scene, metal, 1.12, 0.09, 0.83, 4.69, 0.87, 5.28)
  for (const [x, z, width] of [[2.31, 7.2, 2.1], [-3.35, 6.45, 1.85], [3.85, 4.2, 1.17], [-0.45, 9.6, 1.7]]) {
    const puddle = new T.Mesh(new T.CircleGeometry(1, 13), new T.MeshStandardMaterial({ color: '#665269', roughness: 0.23, metalness: 0.48 }))
    puddle.position.set(x, 0.018, z)
    puddle.rotation.x = -Math.PI / 2
    puddle.scale.set(width * 0.5, width * 0.22, 1)
    scene.add(puddle)
  }

  poster({ title: 'МАМА', subtitle: 'МАЛАЯ МОНЕТНАЯ', detail: 'DRUM & BASS   /   1998', color: '#e6a288', ink: '#372231' }, 1.0, -2.19, 1.42, 2.587).rotation.z = -0.055
  poster({ title: 'ЗВУК', subtitle: 'ПЕТЕРБУРГ', detail: 'ВЕЧЕРИНКА СЕГОДНЯ', color: '#c3b695', ink: '#513444' }, 0.75, 2.23, 1.55, 2.587).rotation.z = 0.067

  for (const z of [-7.5, -3.45, 0.65]) {
    cube(scene, dark, 11.0, 0.27, 0.24, 0, 3.42, z)
    pipe(scene, metal, 0.075, 10.85, 0, 3.15, z, 0, Math.PI / 2)
  }
  for (const side of [-1, 1]) {
    const x = side * 4.97
    pipe(scene, metal, 0.087, 10.34, x, 3, -3.3, Math.PI / 2)
    for (const z of [-6.7, -3.0, 0.45]) cube(scene, redGlow, 0.05, 0.095, 0.74, side * 5.44, 2.32, z)
  }
  scene.add(point(0xc35ac1, 26, 13, -3.7, 2.9, -1.6))
  scene.add(point(0x886aff, 24, 10, 4.2, 2.8, -4.8))
  scene.add(point(0xff845e, 28, 10, 0.1, 2.75, -6.7))
  scene.add(point(0xffa27c, 11, 8, -3.32, 2.25, 1.1))
  scene.add(point(0xbe7498, 11, 8, 3.4, 2.25, 1.1))
  panel(scene, label('МАМА', '#f79883', '#362332'), 2.52, 0.63, 0.0, 2.74, -8.675)
  panel(scene, label('ЗВУК', '#e7ad97', '#39232e'), 0.94, 0.235, 1.55, 2.16, -8.675)
  poster({ title: 'БАС', subtitle: 'СУББОТА НОЧЬЮ', detail: 'РИТМ / ШУМ / СВЕТ', color: '#b27992', ink: '#38293a' }, 0.81, -5.44, 1.69, -1.22, Math.PI / 2)
  poster({ title: 'ВХОД', subtitle: 'ОТКРЫТИЕ', detail: 'ПЕТЕРБУРГ / 1998', color: '#dcc29b', ink: '#4c3740' }, 0.7, 5.44, 1.68, -2.65, -Math.PI / 2)

  const soundSources: T.Vector3[] = []
  const speakerIndicators: T.Mesh<T.BoxGeometry, T.Material>[] = []
  for (const x of [-3.15, 3.15]) {
    const z = -7.97
    solid(black, 1.18, 2.19, 0.74, x, 1.095, z)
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

  solid(wood, 2.72, 1.02, 0.96, 1.7, 0.51, -5.9)
  cube(scene, dark, 2.82, 0.09, 1.05, 1.7, 1.05, -5.9)
  cube(scene, steel, 2.58, 0.064, 0.045, 1.7, 0.92, -5.398)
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
  const barrel = paint('#74445e')
  for (const [x, z] of [[-4.7, -4.8], [4.65, -1.2], [-4.75, 0.55]]) {
    pipe(scene, barrel, 0.36, 0.82, x, 0.42, z)
    for (const y of [0.12, 0.72, 0.83]) pipe(scene, trim, 0.37, 0.037, x, y, z)
    obstacles.push({ left: x - 0.34, right: x + 0.34, front: z - 0.34, back: z + 0.34 })
  }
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
    scene, obstacles, door, beacon, dj, mixer, spare, fixedCable, soundSources, records,
    repairAudio(connected: boolean, playing: boolean) {
      mixerLed.material = connected ? greenGlow : hotRed
      speakerIndicators[1].material = playing ? greenGlow : hotRed
    },
  }
}
