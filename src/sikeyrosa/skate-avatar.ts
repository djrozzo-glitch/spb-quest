import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Skate } from './skate'
import { loadMeshyRider, makeMeshyRider } from './skate-meshy'

const material = (color: string) => new T.MeshStandardMaterial({ color, roughness: .86 })
const up = new T.Vector3(0, 1, 0)

function mesh(parent: T.Object3D, geometry: T.BufferGeometry, paint: T.Material, x = 0, y = 0, z = 0) {
  const part = new T.Mesh(geometry, paint)
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

function placeholder(parent: T.Group) {
  const body = new T.Group()
  parent.add(body)
  const jacket = material('#34635b'), sleeves = material('#29504e'), jeans = material('#344358')
  const seams = material('#9a9f8d'), shoes = material('#292c39'), soles = material('#d4d0bf')
  const skin = material('#bd8e70'), hat = material('#b25036'), brim = material('#713730')
  const pack = material('#c78a58'), straps = material('#57504a')
  const torso = new T.Group()
  body.add(torso)
  mesh(torso, new RoundedBoxGeometry(.28, .47, .43, 3, .1), jacket, 0, .30, 0)
  mesh(torso, new T.BoxGeometry(.012, .33, .018), seams, .142, .31, 0)
  for (const sign of [-1, 1]) {
    mesh(torso, new RoundedBoxGeometry(.034, .104, .114, 2, .014), sleeves, .133, .238, .104 * sign)
    mesh(torso, new RoundedBoxGeometry(.025, .42, .039, 2, .012), straps, .132, .31, .148 * sign)
  }
  mesh(torso, new RoundedBoxGeometry(.195, .36, .33, 3, .061), pack, -.205, .30, 0)
  mesh(torso, new RoundedBoxGeometry(.027, .106, .26, 2, .04), straps, -.304, .234, 0)
  mesh(torso, new T.CylinderGeometry(.063, .066, .106, 12), skin, .026, .556, 0)
  mesh(torso, new RoundedBoxGeometry(.194, .213, .187, 4, .081), skin, .038, .676, 0)
  mesh(torso, new RoundedBoxGeometry(.219, .148, .213, 4, .061), hat, .028, .751, 0)
  mesh(torso, new RoundedBoxGeometry(.211, .039, .221, 3, .016), brim, .034, .696, 0)
  mesh(torso, new T.SphereGeometry(.029, 8, 6), skin, .132, .662, 0)
  const legShape = new T.CylinderGeometry(.066, .077, 1, 11)
  const sleeveShape = new T.CylinderGeometry(.047, .066, 1, 10)
  const limbs = [-1, 1].map(side => {
    const foot = new T.Group()
    body.add(foot)
    mesh(foot, new RoundedBoxGeometry(.265, .095, .117, 3, .034), shoes, .052, .06, 0)
    mesh(foot, new RoundedBoxGeometry(.280, .025, .12, 2, .012), soles, .052, .017, 0)
    mesh(foot, new T.BoxGeometry(.064, .013, .064), seams, .084, .103, 0)
    return {
      side, foot,
      thigh: mesh(body, legShape, jeans), shin: mesh(body, legShape, jeans),
      upper: mesh(body, sleeveShape, sleeves), lower: mesh(body, sleeveShape, jacket),
      hand: mesh(body, new T.SphereGeometry(.048, 10, 8), skin),
    }
  })
  const direction = new T.Vector3()
  function join(part: T.Mesh, a: T.Vector3, b: T.Vector3, width = 1) {
    direction.subVectors(b, a)
    part.position.copy(a).lerp(b, .5)
    part.scale.set(width, direction.length(), width)
    part.quaternion.setFromUnitVectors(up, direction.normalize())
  }
  return {
    body,
    pose(board: Skate, clock: number) {
      const crouch = board.air || board.rail ? .17 : board.push * .067
      const rocking = Math.sin(clock * 11) * board.push
      const hip = .78 - crouch + Math.abs(rocking) * .035
      torso.position.set(-.045, hip, .01)
      torso.rotation.set(.07 + board.steer * .11, -.32 - board.steer * .12, -.095 - crouch * .4)
      for (const { side, foot, thigh, shin, upper, lower, hand } of limbs) {
        const stride = side === 1 ? Math.max(0, rocking) : 0
        foot.position.set(.014 + stride * .29, -stride * .045, side * .224 + stride * .38)
        foot.rotation.y = side * .20
        const knee = new T.Vector3(.135 + crouch * .52, .425 - crouch * .75, side * .174 + stride * .07)
        const hips = new T.Vector3(-.061, hip + .04, side * .134)
        join(thigh, knee, hips, 1.18)
        join(shin, foot.position.clone().add(new T.Vector3(.024, .095, 0)), knee)
        const shoulder = new T.Vector3(-.052, hip + .48, side * .236)
        const elbow = new T.Vector3(-.10 + side * rocking * .10, hip + .28 + crouch, side * (.30 + crouch * .61))
        hand.position.set(.072 + side * rocking * .12, hip + .16 + crouch, side * (.332 + crouch * .78))
        join(upper, elbow, shoulder)
        join(lower, hand.position, elbow, .9)
      }
    },
  }
}

function disposeModel(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>(), textures = new Set<T.Texture>()
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    geometries.add(object.geometry)
    for (const paint of Array.isArray(object.material) ? object.material : [object.material]) materials.add(paint)
  })
  for (const paint of materials) {
    for (const value of Object.values(paint)) if (value instanceof T.Texture) textures.add(value)
    paint.dispose()
  }
  for (const texture of textures) texture.dispose()
  for (const geometry of geometries) geometry.dispose()
}

function checkGlb(bytes: ArrayBuffer) {
  const data = new DataView(bytes)
  if (bytes.byteLength < 20 || data.getUint32(0, true) !== 0x46546c67 || data.getUint32(4, true) !== 2 ||
      data.getUint32(8, true) !== bytes.byteLength || data.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error('Выбери файл GLB, экспортированный из Meshy.')
  }
  const length = data.getUint32(12, true)
  if (length > bytes.byteLength - 20) throw new Error('Файл модели повреждён.')
  const assets: { images?: { uri?: string }[]; buffers?: { uri?: string }[] } =
    JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)))
  if ([...assets.images ?? [], ...assets.buffers ?? []].some(item => item.uri && !item.uri.startsWith('data:'))) {
    throw new Error('Экспортируй GLB со встроенными текстурами.')
  }
}

export function makeAvatar(parent: T.Group) {
  const stock = placeholder(parent)
  const imported = new T.Group()
  imported.rotation.y = Math.PI / 2
  parent.add(imported)
  let builtin: ReturnType<typeof makeMeshyRider> | undefined
  let builtinLoad: Promise<void> | undefined
  let root: T.Object3D | undefined
  let mixer: T.AnimationMixer | undefined
  const clips = new Map<string, T.AnimationAction>()
  let current: T.AnimationAction | undefined
  let revision = 0

  function remove() {
    if (!root) return
    mixer?.stopAllAction()
    if (mixer) mixer.uncacheRoot(mixer.getRoot())
    imported.clear()
    disposeModel(root)
    root = mixer = current = undefined
    clips.clear()
    if (builtin) builtin.mount.visible = true
    stock.body.visible = !builtin
  }

  return {
    loadDefault() {
      builtinLoad ??= loadMeshyRider().then(gltf => {
        builtin = makeMeshyRider(gltf)
        parent.add(builtin.mount)
        builtin.mount.visible = !root
        stock.body.visible = false
      }).catch(error => { console.warn('Built-in skater unavailable', error) })
      return builtinLoad
    },
    async load(file: File) {
      const request = ++revision
      const bytes = await file.arrayBuffer()
      checkGlb(bytes)
      const gltf = await new GLTFLoader().parseAsync(bytes, '')
      const model = gltf.scene
      const bounds = new T.Box3().setFromObject(model, true)
      const height = bounds.max.y - bounds.min.y
      if (!Number.isFinite(height) || height < .00001) {
        disposeModel(model)
        throw new Error('В файле нет модели персонажа.')
      }
      if (request !== revision) { disposeModel(model); return false }
      const scale = 1.72 / height
      const center = bounds.getCenter(new T.Vector3())
      const original = new T.Group()
      original.add(model)
      original.scale.setScalar(scale)
      original.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
      remove()
      root = original
      imported.add(original)
      imported.rotation.y = Math.PI / 2
      stock.body.visible = false
      if (builtin) builtin.mount.visible = false
      mixer = new T.AnimationMixer(model)
      for (const [state, pattern] of Object.entries({ idle: /idle|stand/i, push: /push/i, roll: /skate|ride|roll/i, air: /jump|ollie/i })) {
        const clip = gltf.animations.find(animation => pattern.test(animation.name))
        if (clip) clips.set(state, mixer.clipAction(clip))
      }
      return true
    },
    reset() { revision++; remove() },
    rotate() { imported.rotation.y += Math.PI / 2 },
    pose(board: Skate, time: number, delta: number) {
      if (!root) {
        if (builtin) builtin.pose(board, delta)
        else {
          stock.pose(board, time)
          stock.body.rotation.x = board.air && board.trick === 'Сальто' ? Math.min(1, board.airTime / .90) * Math.PI * 2 : 0
        }
        return
      }
      imported.rotation.z = board.steer * .11
      imported.position.y = board.air ? .035 : Math.sin(time * 10) * .015 * board.push
      const action = clips.get(board.air ? 'air' : board.push > .2 ? 'push' : board.speed > .5 ? 'roll' : 'idle') ?? clips.get('idle')
      if (action !== current) {
        current?.fadeOut(.18)
        action?.reset().fadeIn(.18).play()
        current = action
      }
      mixer?.update(delta)
    },
  }
}
