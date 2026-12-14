/// <reference types="vite/client" />
import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import riderUrl from './assets/meshy-skater.glb.gz?url&inline'
import deckUrl from './assets/meshy-skateboard.glb.gz?url&inline'
import { spinProgress, type Skate } from './skate'

const yAxis = new T.Vector3(0, 1, 0)
const steady = T.MathUtils.smoothstep

export async function compressedGLB(url: string) {
  const file = await fetch(url)
  if (!file.ok || !file.body) throw new Error('Could not open the built-in skate model')
  const unpacked = file.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = await new Response(unpacked).arrayBuffer()
  return new GLTFLoader().parseAsync(bytes, '')
}

export const loadMeshyRider = () => compressedGLB(riderUrl)
export const loadMeshyDeck = () => compressedGLB(deckUrl)

export function fitMeshyDeck(root: T.Object3D) {
  const bounds = new T.Box3().setFromObject(root, true)
  const middle = bounds.getCenter(new T.Vector3())
  const scale = .82 / (bounds.max.x - bounds.min.x)
  const alignment = new T.Group()
  alignment.rotation.y = Math.PI / 2
  alignment.add(root)
  root.scale.multiplyScalar(scale)
  root.position.set(-middle.x * scale, -bounds.min.y * scale, -middle.z * scale)

  // The curved nose and tail sit above the standing surface at the center.
  let surface = bounds.min.y
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    const positions = object.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      if (Math.abs(positions.getX(i) - middle.x) < .21) surface = Math.max(surface, positions.getY(i))
    }
  })
  return { alignment, standingHeight: (surface - bounds.min.y) * scale }
}

type Foot = { thigh: T.Bone; shin: T.Bone; ankle: T.Bone; sole: number; rest: T.Quaternion; sign: number }

function turnBone(bone: T.Bone, next: T.Bone, towards: T.Vector3) {
  const origin = bone.getWorldPosition(new T.Vector3())
  const from = next.getWorldPosition(new T.Vector3()).sub(origin).normalize()
  const to = towards.clone().sub(origin).normalize()
  if (to.lengthSq() < .0001 || from.lengthSq() < .0001) return
  const adjust = new T.Quaternion().setFromUnitVectors(from, to)
  const world = bone.getWorldQuaternion(new T.Quaternion()).premultiply(adjust)
  const parent = bone.parent!.getWorldQuaternion(new T.Quaternion())
  bone.quaternion.copy(parent.invert().multiply(world))
  bone.updateWorldMatrix(false, true)
}

function groundFoot(foot: Foot, mount: T.Group, actorYaw: number, x: number, y: number, z: number, yaw: number, weight = 1) {
  const { thigh, shin, ankle, rest } = foot
  const joints = [thigh, shin, ankle]
  const raw = weight < 1 ? joints.map(bone => bone.quaternion.clone()) : undefined
  const origin = thigh.getWorldPosition(new T.Vector3())
  const knee = shin.getWorldPosition(new T.Vector3())
  const ankleNow = ankle.getWorldPosition(new T.Vector3())
  const target = mount.localToWorld(new T.Vector3(x, y, z))
  const direction = target.clone().sub(origin)
  const upper = origin.distanceTo(knee)
  const lower = knee.distanceTo(ankleNow)
  const reach = T.MathUtils.clamp(direction.length(), Math.abs(upper - lower) + .001, upper + lower - .001)
  direction.normalize()
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
  const alongWorld = mount.getWorldQuaternion(new T.Quaternion())
  const ahead = new T.Vector3(foot.sign * .16, 0, 1).applyAxisAngle(yAxis, actorYaw).applyQuaternion(alongWorld)
  ahead.addScaledVector(direction, -ahead.dot(direction)).normalize()
  const kneeTarget = origin.clone().addScaledVector(direction, along)
    .addScaledVector(ahead, Math.sqrt(Math.max(0, upper * upper - along * along)))
  turnBone(thigh, shin, kneeTarget)
  turnBone(shin, ankle, target)
  const flat = alongWorld.multiply(new T.Quaternion().setFromAxisAngle(yAxis, yaw)).multiply(rest)
  const shinWorld = shin.getWorldQuaternion(new T.Quaternion())
  ankle.quaternion.copy(shinWorld.invert().multiply(flat))
  raw?.forEach((rotation, index) => joints[index].quaternion.slerp(rotation, 1 - weight))
}

export function makeMeshyRider(gltf: GLTF) {
  const root = gltf.scene
  const bounds = new T.Box3().setFromObject(root, true)
  const size = bounds.getSize(new T.Vector3())
  const center = bounds.getCenter(new T.Vector3())
  const scale = 1.72 / size.y

  const mount = new T.Group()
  mount.name = 'Meshy skater'
  const centered = new T.Group()
  centered.scale.setScalar(scale)
  centered.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
  centered.add(root)
  const pivot = new T.Group()
  pivot.add(centered)
  mount.add(pivot)
  mount.updateWorldMatrix(true, true)
  const bones: T.Bone[] = []
  root.traverse(object => { if (object instanceof T.Bone) bones.push(object) })
  const bone = (name: string) => {
    const match = bones.find(entry => entry.name.endsWith(name))
    if (!match) throw new Error('The Meshy skater rig is missing ' + name)
    return match
  }
  const hips = bone('Hips')
  const grabArm = bone('LeftArm'), grabElbow = bone('LeftForeArm'), grabHand = bone('LeftHand')
  const restHips = hips.position.clone()
  const feet = ['Left', 'Right'].map((side, index) => {
    const ankle = bone(side + 'Foot')
    return {
      thigh: bone(side + 'UpLeg'), shin: bone(side + 'Leg'), ankle,
      sole: mount.worldToLocal(ankle.getWorldPosition(new T.Vector3())).y,
      rest: ankle.getWorldQuaternion(new T.Quaternion()),
      sign: index === 0 ? 1 : -1,
    }
  })
  mount.rotation.y = Math.PI / 2

  const mixer = new T.AnimationMixer(root)
  const clip = (name: string) => {
    const value = gltf.animations.find(entry => entry.name === name)
    if (!value) throw new Error('The Meshy skater is missing ' + name)
    return value
  }
  const balance = mixer.clipAction(clip('Stand_on_Pole_and_Balance'))
  // Match the planted stance used in the Blender scene. Fade the moving
  // balance clip in with wheel speed, including when rolling backwards.
  const idle = mixer.clipAction(balance.getClip().clone())
  idle.time = .12
  const sampledHips = restHips.clone()
  const walk = mixer.clipAction(clip('Walking'))
  const run = mixer.clipAction(clip('Running'))
  const backflip = mixer.clipAction(clip('Backflip'))
  const spin = mixer.clipAction(clip('_360_Power_Spin_Jump'))
  const wall = mixer.clipAction(clip('Wall_Flip'))
  const actions = [idle, balance, walk, run, backflip, spin, wall]
  for (const action of actions) action.play()
  // The source includes a wind-up and a long recovery. Use the airborne portion.
  const takeoff = .67
  const touchdown = 1.55
  let fastPush = false
  let pushWeight = 0
  let runWeight = 0
  let clock = 0

  return {
    mount,
    pose(board: Skate, delta: number) {
      clock += delta
      const somersault = board.air && board.trick === 'Сальто'
      const spinning = board.air && board.trick === 'Спин 360°'
      const wallFlip = board.air && board.trick === 'Сальто от стены'
      const special = somersault || spinning || wallFlip
      const targetPush = board.air || board.rail ? 0 : board.push
      pushWeight = T.MathUtils.lerp(pushWeight, targetPush, Math.min(1, delta * 10))
      const speed = Math.abs(board.speed)
      const direction = board.speed < 0 ? -1 : 1
      if (speed > 5.2) fastPush = true
      if (speed < 4.7) fastPush = false
      runWeight = T.MathUtils.lerp(runWeight, Number(fastPush), Math.min(1, delta * 8))
      const airtime = Math.min(1, board.airTime / board.flightTime)
      const spinTime = spinning ? spinProgress(board) : 0
      const spinEntry = steady(spinTime, 0, .13)
      const dock = spinning ? 1 - spinEntry * (1 - steady(spinTime, .83, 1)) : special ? steady(airtime, .84, 1) : 1
      const planted = special ? dock : 1 - pushWeight
      const moving = steady(speed, .12, 2.4)
      idle.setEffectiveWeight(planted * (1 - moving))
      balance.setEffectiveWeight(planted * moving)
      walk.setEffectiveWeight(special ? 0 : pushWeight * (1 - runWeight))
      run.setEffectiveWeight(special ? 0 : pushWeight * runWeight)
      backflip.setEffectiveWeight(somersault ? 1 - dock : 0)
      spin.setEffectiveWeight(spinning ? 1 - dock : 0)
      wall.setEffectiveWeight(wallFlip ? 1 - dock : 0)
      const turnForFlip = somersault ? steady(airtime, 0, .21) * (1 - steady(airtime, .73, 1)) : 0
      const wallTurn = Math.atan2(Math.sin(board.wallFacing - board.yaw), Math.cos(board.wallFacing - board.yaw))
      const heading = wallFlip ? (Math.PI / 2 + wallTurn) * (1 - steady(airtime, .19, .95))
        : spinning ? Math.PI / 2 * spinEntry * (1 - steady(spinTime, .72, 1))
        : somersault ? Math.PI * .34 * turnForFlip : Math.PI / 2 * pushWeight * direction
      pivot.rotation.y = heading
      const phase = clock * (.81 + runWeight * .51) % 1
      walk.time = phase * walk.getClip().duration
      run.time = phase * run.getClip().duration
      balance.time = clock % balance.getClip().duration
      backflip.time = T.MathUtils.lerp(takeoff, touchdown, airtime)
      spin.time = T.MathUtils.lerp(.79, 2.46, spinTime)
      wall.time = T.MathUtils.lerp(.48, 1.86, airtime)
      // Three can skip writes on an unchanged frame. Never accumulate the
      // crouch offset on top of the previous frame's procedural adjustment.
      hips.position.copy(sampledHips)
      mixer.update(0)
      sampledHips.copy(hips.position)
      if (special) {
        hips.position.x = restHips.x
        hips.position.y = T.MathUtils.lerp(restHips.y + (hips.position.y - restHips.y) * (somersault ? .59 : .35), restHips.y - 12, dock)
        hips.position.z = restHips.z + (wallFlip ? 17 * (1 - steady(airtime, .04, .32)) : 0)
        if (!dock) return
      } else {
        const tuck = board.air ? Math.sin(airtime * Math.PI) : 0
        const grab = board.trick === 'Грэб' ? tuck : 0
        hips.position.x = restHips.x * .5 + (board.steer * 2.6)
        hips.position.y = restHips.y - 12 - tuck * 9 - grab * 22 + (hips.position.y - restHips.y) * .25
        hips.position.z = restHips.z - 2.9
      }
      mount.updateWorldMatrix(true, true)

      for (const foot of feet) {
        const back = foot.sign < 0
        const stride = back && !board.air && !board.rail ? pushWeight : 0
        const swing = Math.sin(phase * Math.PI * 2 - Math.PI / 2)
        const offDeck = steady(swing, -.73, .18) * stride
        const recover = steady(phase, .61, .88) * stride
        const toeX = .218 * foot.sign - .32 * swing * stride * direction
        const toeY = foot.sole + (board.air && !special ? .055 * Math.sin(airtime * Math.PI) : 0) - .106 * offDeck + .14 * recover
        const toeYaw = back ? -.17 + stride * 1.18 : .34 + pushWeight * .57
        groundFoot(foot, mount, heading, toeX, toeY, -.052 + offDeck * .25, toeYaw, dock)
      }
      if (board.trick === 'Грэб') {
        const grab = steady(airtime, .09, .40) * (1 - steady(airtime, .60, .96))
        const edge = mount.localToWorld(new T.Vector3(.18, .14, -.12))
        const hand = grabHand.getWorldPosition(new T.Vector3()).lerp(edge, grab)
        const elbow = grabElbow.getWorldPosition(new T.Vector3()).lerp(mount.localToWorld(new T.Vector3(.21, .48, -.24)), grab)
        turnBone(grabArm, grabElbow, elbow)
        turnBone(grabElbow, grabHand, hand)
      }
    },
  }
}
